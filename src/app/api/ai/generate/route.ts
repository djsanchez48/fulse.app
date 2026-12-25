import { NextRequest, NextResponse } from "next/server";
import { generateRecipe } from "@/lib/ai/recipe-generator";
import { currentUser, unauthorized } from "@/lib/auth/current-user";
import { overMonthlyQuota } from "@/lib/ai/quota-guard";

export async function POST(req: NextRequest) {
  try {
    const user = await currentUser();
    if (!user) return unauthorized();
    const over = await overMonthlyQuota(user.id);
    if (over) return over;
    const { messages } = await req.json();

    if (!messages || !Array.isArray(messages) || messages.length === 0) {
      return NextResponse.json(
        { error: "api_error.messages_required" },
        { status: 400 },
      );
    }

    const recipe = await generateRecipe(user.id, messages);
    return NextResponse.json(recipe);
  } catch (error) {
    console.error("AI generation error:", error);
    return NextResponse.json(
      { error: "api_error.recipe_generate_failed" },
      { status: 500 },
    );
  }
}
