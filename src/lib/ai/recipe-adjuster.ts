import OpenAI from "openai";
import { prisma } from "@/lib/prisma";
import { generatedRecipeSchema, type GeneratedRecipe } from "@/types/schemas";
import { buildMemoryBlock, type MemoryProfileData } from "./recipe-generator";

const deepseek = new OpenAI({
  apiKey: process.env.DEEPSEEK_API_KEY,
  baseURL: process.env.DEEPSEEK_BASE_URL ?? "https://api.deepseek.com/v1",
});

export interface AdjustableRecipe {
  title: string;
  description: string | null;
  steps: string[];
  prepTimeMinutes: number | null;
  cookTimeMinutes: number | null;
  servings: number | null;
  tags: string[];
  ingredients: {
    name: string;
    quantity: number | null;
    unit: string | null;
    quantityText: string | null;
    note: string | null;
  }[];
}

export interface EditorProfile {
  allergies: string[];
  restrictions: string[];
  dislikedIngredients: string[];
  lovedIngredients: string[];
  equipment: string[];
  memoryProfile?: MemoryProfileData;
}

/**
 * The editor's own system prompt. It used to reuse the generator's, which opens
 * with "You are an expert chef, GENERATE ONE recipe" and drags along the
 * nutrition and profileHints instructions: all of that pushes the model to write
 * a new recipe instead of editing the one at hand. Measured: with the
 * generator's prompt the model renamed the recipe in 2 out of 3 adjustments.
 *
 * The parts of the profile that do apply to an edit are kept (allergies,
 * restrictions, equipment, tastes). knowledgeProfile is left out: it is long
 * context about habits that, in an edit, only adds pressure to rewrite.
 *
 * The prompt text itself stays in Spanish on purpose — it tells the model to
 * produce Spanish recipes, so translating it would change the output.
 */
export function buildEditSystemPrompt(profile: EditorProfile): string {
  const list = (xs: string[], empty: string) => (xs.length > 0 ? xs.join(", ") : empty);

  let prompt = [
    "Eres un editor de recetas, no un generador.",
    "Recibes una receta que el usuario YA tiene guardada y afinada, y una instrucción de cambio.",
    "Tu trabajo es aplicar ESE cambio y nada más. La receta es del usuario, no tuya:",
    "no es una oportunidad para mejorarla, reescribirla con tu estilo ni hacerla más vistosa.",
    "",
    "Perfil del usuario (respétalo siempre):",
    `- Alergias: ${list(profile.allergies, "ninguna")} — NUNCA incluir estos ingredientes`,
    `- Restricciones: ${list(profile.restrictions, "ninguna")}`,
    `- No le gusta: ${list(profile.dislikedIngredients, "ninguno")}`,
    `- Le encanta: ${list(profile.lovedIngredients, "ninguno")}`,
    `- Equipo disponible: ${list(profile.equipment, "utensilios básicos")}`,
  ].join("\n");

  prompt += buildMemoryBlock(profile.memoryProfile, "es");

  prompt += [
    "",
    "",
    "Responde ÚNICAMENTE con un objeto JSON válido, con exactamente las mismas claves",
    "que la receta que recibes (title, description, prepTimeMinutes, cookTimeMinutes,",
    "servings, tags, ingredients[{name, quantity, unit, quantityText, note}], steps[]).",
    "Sin texto adicional y sin campos de más.",
  ].join("\n");

  return prompt;
}

/**
 * Asks for the COMPLETE modified recipe, not a partial patch: a patch is
 * ambiguous about arrays (are those three steps the only ones, or the ones that
 * changed?) and would force a new schema. Reusing generatedRecipeSchema, which
 * is already tested, keeps the safety in the diff the user confirms.
 *
 * Steps are numbered outside the JSON: without a visible anchor the model has
 * nothing to "return to" when it should hand back unchanged text verbatim.
 */
export function buildAdjustPrompt(recipe: AdjustableRecipe, instruction: string): string {
  const numberedSteps = recipe.steps.map((p, i) => `${i + 1}. ${p}`).join("\n");

  return [
    "Receta actual del usuario:",
    "",
    JSON.stringify(recipe, null, 2),
    "",
    "Sus pasos, numerados:",
    numberedSteps,
    "",
    `Instrucción de cambio: "${instruction.trim()}"`,
    "",
    "Devuelve la receta COMPLETA ya ajustada.",
    "",
    "Qué NO debes tocar salvo que la instrucción lo pida explícitamente:",
    "- El título. Ni para añadirle \"(versión X)\" ni nada parecido.",
    "- La descripción.",
    "- Los tags.",
    "- El texto de cualquier paso que el cambio no afecte: cópialo CARÁCTER POR CARÁCTER.",
    "- Los ingredientes que siguen siendo necesarios, con su cantidad y su nota.",
    "",
    "Qué sí:",
    "- Aplica el cambio pedido, y solo sus consecuencias necesarias.",
    "- Si cambian las cantidades, ajusta las porciones, y al revés, para que sean coherentes.",
    "- Mantén el idioma original de la receta.",
    "",
    "Antes de responder, compara tu resultado con la receta original: si cambiaste algo",
    "que la instrucción no pedía, devuélvelo a como estaba.",
  ].join("\n");
}

export interface AdjustResult {
  recipe: GeneratedRecipe;
}

export async function adjustRecipe(
  userId: string,
  recipe: AdjustableRecipe,
  instruction: string,
): Promise<AdjustResult> {
  const profile = await prisma.userProfile.findUnique({ where: { userId } });

  const rawProfile = profile ?? {
    allergies: [], restrictions: [], dislikedIngredients: [],
    lovedIngredients: [], equipment: [], defaultServings: 2,
  };

  // The profile matters here as much as when generating: "adapt it to my
  // airfryer" works because the prompt already injects the user's equipment.
  const memoryProfile = profile?.memoryEnabled
    ? (profile.memoryProfile as MemoryProfileData | undefined)
    : undefined;

  const response = await deepseek.chat.completions.create({
    model: process.env.DEEPSEEK_MODEL ?? "deepseek-chat",
    messages: [
      {
        role: "system",
        content: buildEditSystemPrompt({ ...rawProfile, memoryProfile }),
      },
      { role: "user", content: buildAdjustPrompt(recipe, instruction) },
    ],
    response_format: { type: "json_object" },
    // DeepSeek defaults to temperature 1.0. Measured by repeating the same
    // adjustment on the same recipe, that gave erratic results: between 1 and 5
    // of 5 steps rewritten from one run to the next. Editing is a deterministic
    // task, not a creative one.
    temperature: 0.2,
  });

  await prisma.aiGeneration.create({
    data: {
      provider: "deepseek",
      model: process.env.DEEPSEEK_MODEL ?? "deepseek-chat",
      promptTokens: response.usage?.prompt_tokens,
      completionTokens: response.usage?.completion_tokens,
      userId,
    },
  });

  const content = response.choices[0]?.message?.content ?? "{}";

  // If it does not validate, discard it with a clear error instead of trying to
  // repair a broken response and ending up saving something half-formed.
  const parsed = generatedRecipeSchema.safeParse(JSON.parse(content));
  if (!parsed.success) {
    throw new Error("api_error.ai_invalid_format");
  }

  return { recipe: parsed.data };
}
