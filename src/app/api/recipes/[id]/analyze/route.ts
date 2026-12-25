import { NextRequest, NextResponse } from "next/server";
import OpenAI from "openai";
import { prisma } from "@/lib/prisma";
import { currentUser, unauthorized } from "@/lib/auth/current-user";
import { overMonthlyQuota } from "@/lib/ai/quota-guard";

const deepseek = new OpenAI({
  apiKey: process.env.DEEPSEEK_API_KEY,
  baseURL: process.env.DEEPSEEK_BASE_URL ?? "https://api.deepseek.com/v1",
});

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const user = await currentUser();
    if (!user) return unauthorized();
    const over = await overMonthlyQuota(user.id);
    if (over) return over;
    const body = await req.json().catch(() => ({}));
    const force = body?.force === true;

    const recipe = await prisma.recipe.findUnique({
      where: { id },
      include: { ingredients: { include: { ingredient: true } } },
    });

    // Not mine answers exactly like not there, so the id cannot be used to
    // confirm that someone else's recipe exists.
    if (!recipe || recipe.userId !== user.id) {
      return NextResponse.json({ error: "api_error.recipe_not_found" }, { status: 404 });
    }

    if (recipe.nutriAnalyzedAt && !force) {
      return NextResponse.json({
        caloriesPerServing: recipe.caloriesPerServing,
        proteinG: recipe.proteinG,
        carbsG: recipe.carbsG,
        fatG: recipe.fatG,
        nutriBadges: recipe.nutriBadges,
        cached: true,
      });
    }

    const ingText = recipe.ingredients
      .map((ri) => `${ri.quantity ?? ""} ${ri.unit ?? ""} ${ri.ingredient.name}`.trim())
      .join(", ");

    const response = await deepseek.chat.completions.create({
      model: process.env.DEEPSEEK_MODEL ?? "deepseek-chat",
      messages: [
        {
          role: "system",
          content: "Eres un analista nutricional. Estima calorías y macros por porción y asigna badges cualitativos.",
        },
        {
          role: "user",
          content: `Receta: ${recipe.title}\nPorciones: ${recipe.servings ?? 2}\nIngredientes: ${ingText}\n\nResponde JSON: { "caloriesPerServing": number, "proteinG": number, "carbsG": number, "fatG": number, "nutriBadges": ["alta_proteina"|"ligera"|"buena_fibra"|"dulce"|"contundente"|"alta_fibra"|"baja_azucar"|"alto_sodio"] }`,
        },
      ],
      response_format: { type: "json_object" },
    });

    // Costaba plata y no dejaba rastro, así que el gasto de analizar la
    // nutrición era invisible y ningún tope podía verlo.
    await prisma.aiGeneration.create({
      data: {
        provider: "deepseek",
        model: process.env.DEEPSEEK_MODEL ?? "deepseek-chat",
        promptTokens: response.usage?.prompt_tokens,
        completionTokens: response.usage?.completion_tokens,
        userId: user.id,
      },
    });

    const content = response.choices[0]?.message?.content ?? "{}";
    const analysis = JSON.parse(content);

    const updated = await prisma.recipe.update({
      where: { id },
      data: {
        caloriesPerServing: analysis.caloriesPerServing ?? null,
        proteinG: analysis.proteinG ?? null,
        carbsG: analysis.carbsG ?? null,
        fatG: analysis.fatG ?? null,
        nutriBadges: analysis.nutriBadges ?? [],
        nutriAnalyzedAt: new Date(),
      },
    });

    return NextResponse.json({
      caloriesPerServing: updated.caloriesPerServing,
      proteinG: updated.proteinG,
      carbsG: updated.carbsG,
      fatG: updated.fatG,
      nutriBadges: updated.nutriBadges,
      cached: false,
    });
  } catch (error) {
    console.error("Analyze error:", error);
    return NextResponse.json({ error: "api_error.analyze_failed" }, { status: 500 });
  }
}
