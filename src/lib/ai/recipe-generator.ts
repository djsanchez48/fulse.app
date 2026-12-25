import OpenAI from "openai";
import { prisma } from "@/lib/prisma";
import { generatedRecipeSchema, type GeneratedRecipe } from "@/types/schemas";
import { translations } from "@/lib/i18n";

const deepseek = new OpenAI({
  apiKey: process.env.DEEPSEEK_API_KEY,
  baseURL: process.env.DEEPSEEK_BASE_URL ?? "https://api.deepseek.com/v1",
});

/**
 * Ingredients that show up in almost any recipe: as "the ingredients you use
 * most" they say nothing about the user's taste and narrow the variety.
 */
const GENERIC_INGREDIENTS = new Set([
  "sal", "pimienta", "pimienta negra", "agua", "aceite", "aceite de oliva",
  "aceite de cocina", "ajo", "azúcar", "azucar", "harina", "mantequilla",
  "cebolla", "limón", "limon", "vinagre",
]);

export interface MemoryProfileData {
  ingredients?: Record<string, { score: number; count: number }>;
  tags?: Record<string, { score: number; count: number }>;
  badges?: Record<string, { score: number; count: number }>;
}

export function buildMemoryBlock(memoryProfile: MemoryProfileData | undefined, lang: "es" | "en" = "es"): string {
  if (!memoryProfile) return "";

  // Salt, garlic and oil are in everything: telling the model "you use a lot of
  // garlic" is noise, not signal. And with count >= 2, two recipes were enough
  // for a generic ingredient to become the user's signature.
  const topIngredients = Object.entries(memoryProfile.ingredients ?? {})
    .filter(([name]) => !GENERIC_INGREDIENTS.has(name.trim().toLowerCase()))
    .filter(([, d]) => d.score > 0 && d.count >= 3)
    .sort((a, b) => b[1].score - a[1].score)
    .slice(0, 5)
    .map(([name, d]) => `${name} (${d.count} recetas)`);

  const topStyles = [
    ...Object.entries(memoryProfile.tags ?? {}),
    ...Object.entries(memoryProfile.badges ?? {}),
  ]
    .filter(([, d]) => d.score > 0 && d.count >= 3)
    .sort((a, b) => b[1].score - a[1].score)
    .slice(0, 3)
    .map(([name]) => name);

  if (topIngredients.length === 0 && topStyles.length === 0) return "";

  const parts: string[] = [];

  if (topIngredients.length > 0) {
    parts.push(
      lang === "es"
        ? `Ingredientes que más usás: ${topIngredients.join(", ")}.`
        : `Most used ingredients: ${topIngredients.join(", ")}.`,
    );
  }

  if (topStyles.length > 0) {
    parts.push(
      lang === "es"
        ? `Estilos y preferencias frecuentes: ${topStyles.join(", ")}.`
        : `Frequent styles and preferences: ${topStyles.join(", ")}.`,
    );
  }

  const guidance = lang === "es"
    ? "\nUsá esta información para orientar las recetas, pero no la trates como una restricción obligatoria."
    : "\nUse this information to guide recipes, but do not treat it as a mandatory restriction.";

  const header = lang === "es"
    ? "\n\nSegún tu historial en Fulse, estos son tus ingredientes y estilos más frecuentes (orientativo, no restrictivo):"
    : "\n\nBased on your Fulse history, these are your most frequent ingredients and styles (advisory, not restrictive):";

  return `${header}\n${parts.join("\n")}${guidance}`;
}

export function buildSystemPrompt(
  profile: {
    allergies: string[];
    restrictions: string[];
    dislikedIngredients: string[];
    lovedIngredients: string[];
    equipment: string[];
    defaultServings: number;
    goals?: string[];
    memoryProfile?: MemoryProfileData;
    knowledgeProfile?: string | null;
  },
  lang: "es" | "en" = "es",
) {
  const template = translations[lang]["ai.system_prompt"] as string;
  let prompt = template
    .replace("{allergies}", profile.allergies.join(", ") || "ninguna")
    .replace("{restrictions}", profile.restrictions.join(", ") || "ninguna")
    .replace("{dislikedIngredients}", profile.dislikedIngredients.join(", ") || "ninguno")
    .replace("{lovedIngredients}", profile.lovedIngredients.join(", ") || "ninguno")
    .replace("{equipment}", profile.equipment.join(", ") || "utensilios básicos")
    .replace("{defaultServings}", profile.defaultServings.toString());

  if (profile.goals && profile.goals.length > 0) {
    // The goal is context, not the theme of the dish. Without this clarification
    // every recipe converged on the same shape (protein + rice + vegetable) and
    // the goal leaked in as a cooking step.
    prompt += `\n\nObjetivo de fondo del usuario: ${profile.goals.join(", ")}. Tenlo en cuenta SIN caer en restricción extrema: porciones razonables, nunca menos de ~350 kcal por comida principal, sin lenguaje de dieta ni culpa.\n\nMUY IMPORTANTE: este objetivo es contexto, NO es el tema de la receta. No lo menciones en el título ni en la descripción, y NUNCA lo conviertas en un paso de cocina (nada de "acompaña con arroz para completar los carbohidratos" ni "ideal para después de entrenar" como paso). Los pasos son instrucciones de cocina y nada más. Tampoco dejes que el objetivo decida siempre el mismo tipo de plato: una receta puede servir al objetivo siendo un guiso, una sopa, algo al horno o una ensalada contundente.`;
  }

  prompt += buildMemoryBlock(profile.memoryProfile, lang);

  if (profile.knowledgeProfile && profile.knowledgeProfile.trim().length > 0) {
    prompt += `\n\nConocimiento del usuario (contexto valioso sobre sus hábitos, entrenamiento y preferencias):\n${profile.knowledgeProfile.trim()}\n\nUsá este conocimiento para adaptar las recetas al contexto del usuario (hora del día, si entrenó, ingredientes disponibles, etc.), pero no lo cites textualmente ni lo menciones explícitamente en la respuesta. Es trasfondo: no debe decidir qué plato proponés ni estrechar la variedad.`;
  }

  prompt += "\n\nAdemás, si el usuario menciona EXPLÍCITAMENTE una PREFERENCIA ESTABLE y PERMANENTE (NO una instrucción puntual), emite un campo 'profileHints'. Es CRÍTICO que NO inventes ni asumas nada. Reglas ESTRICTAS:\n- Solo emite hint si el usuario DICE TEXTUALMENTE cosas como 'odio X', 'nunca como X', 'me encanta X', 'siempre cocino en mi Y'.\n- NUNCA emitas 'possible_allergy' a menos que el usuario DIGA EXPLÍCITAMENTE 'soy alérgico/a a X' o 'no puedo comer X porque me hace mal'. No infieras alergias.\n- Instrucciones PUNTUALES que NO generan hint: 'hoy sin horno', 'esta vez sin cebolla', 'no tengo tomate', 'son las 10pm', 'algo rápido', 'para 3 personas'.\n- Ante la MÍNIMA duda, NO emitas el hint. Es mejor no emitir nada que equivocarte.\n- Máximo 1 hint. Formato: [{ \"type\": \"disliked_ingredient\"|\"loved_ingredient\"|\"equipment\"|\"possible_allergy\", \"value\": \"nombre\", \"evidence\": \"frase textual del usuario\" }].";

  return prompt;
}

async function validateAndRetry(
  content: string,
  messages: { role: "system" | "user" | "assistant"; content: string }[],
): Promise<GeneratedRecipe> {
  try {
    const parsed = JSON.parse(content);
    return generatedRecipeSchema.parse(parsed);
  } catch {
    const retry = await deepseek.chat.completions.create({
      model: process.env.DEEPSEEK_MODEL ?? "deepseek-chat",
      messages: [
        ...messages,
        {
          role: "user",
          content:
            "Tu respuesta anterior no fue un JSON válido con la estructura requerida. Responde ÚNICAMENTE con el JSON, sin texto adicional.",
        },
      ],
      response_format: { type: "json_object" },
    });

    const retryContent = retry.choices[0]?.message?.content ?? "{}";
    const parsed = JSON.parse(retryContent);
    return generatedRecipeSchema.parse(parsed);
  }
}

/**
 * Keeps one person's draft strip short. Scoped to them on purpose: unscoped,
 * generating a recipe would delete somebody else's drafts, because the ten
 * newest in the whole database are not the ten newest of anyone in particular.
 */
async function lazyCleanupDrafts(userId: string) {
  const count = await prisma.generationDraft.count({ where: { userId } });
  if (count >= 10) {
    const toDelete = await prisma.generationDraft.findMany({
      where: { userId },
      orderBy: { createdAt: "asc" },
      take: count - 9,
      select: { id: true },
    });
    await prisma.generationDraft.deleteMany({
      where: { userId, id: { in: toDelete.map((d) => d.id) } },
    });
  }

  const ninetyDaysAgo = new Date();
  ninetyDaysAgo.setDate(ninetyDaysAgo.getDate() - 90);
  await prisma.generationDraft.deleteMany({
    where: { userId, createdAt: { lt: ninetyDaysAgo } },
  });
}

export async function generateRecipe(
  userId: string,
  messages: { role: "system" | "user" | "assistant"; content: string }[],
): Promise<GeneratedRecipe & { draftId: string }> {
  const profile = await prisma.userProfile.findUnique({
    where: { userId },
  });

  const rawProfile = profile ?? {
    allergies: [],
    restrictions: [],
    dislikedIngredients: [],
    lovedIngredients: [],
    equipment: [],
    defaultServings: 2,
  };

  const memoryProfile = profile?.memoryEnabled
    ? (profile.memoryProfile as MemoryProfileData | undefined)
    : undefined;

  const systemMessage = {
    role: "system" as const,
    content: buildSystemPrompt(
      { ...rawProfile, memoryProfile, knowledgeProfile: profile?.knowledgeProfile },
    ),
  };

  const fullMessages = [systemMessage, ...messages];

  const response = await deepseek.chat.completions.create({
    model: process.env.DEEPSEEK_MODEL ?? "deepseek-chat",
    messages: fullMessages,
    response_format: { type: "json_object" },
    // Declared on purpose: generating IS creative, so it is not lowered here the
    // way it is in recipe-adjuster. Explicit so it does not shift if DeepSeek
    // moves its default (1.0 today).
    temperature: 1.0,
  });

  const content = response.choices[0]?.message?.content ?? "{}";
  const recipe = await validateAndRetry(content, fullMessages);

  await prisma.aiGeneration.create({
    data: {
      provider: "deepseek",
      model: process.env.DEEPSEEK_MODEL ?? "deepseek-chat",
      promptTokens: response.usage?.prompt_tokens,
      completionTokens: response.usage?.completion_tokens,
      userId,
    },
  });

  await lazyCleanupDrafts(userId);

  const lastUserMessage = messages
    .filter((m) => m.role === "user")
    .pop();

  const draft = await prisma.generationDraft.create({
    data: {
      prompt: lastUserMessage?.content ?? "",
      recipeJson: JSON.parse(JSON.stringify(recipe)),
      userId,
    },
  });

  return { ...recipe, draftId: draft.id };
}
