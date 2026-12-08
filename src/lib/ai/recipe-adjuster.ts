import OpenAI from "openai";
import { prisma } from "@/lib/prisma";
import { generatedRecipeSchema, type GeneratedRecipe } from "@/types/schemas";
import { buildMemoryBlock, type MemoryProfileData } from "./recipe-generator";

const deepseek = new OpenAI({
  apiKey: process.env.DEEPSEEK_API_KEY,
  baseURL: process.env.DEEPSEEK_BASE_URL ?? "https://api.deepseek.com/v1",
});

export interface RecipeParaAjustar {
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

export interface PerfilParaEditar {
  allergies: string[];
  restrictions: string[];
  dislikedIngredients: string[];
  lovedIngredients: string[];
  equipment: string[];
  memoryProfile?: MemoryProfileData;
}

/**
 * Prompt de sistema propio del editor. Antes se reutilizaba el del generador,
 * que empieza con "Eres un chef experto, GENERA UNA receta" y arrastra las
 * instrucciones de nutricion y de profileHints: todo eso empuja a escribir una
 * receta nueva en vez de editar la que hay. Medido: con el prompt del generador
 * el modelo renombraba la receta en 2 de cada 3 ajustes.
 *
 * Se conserva el perfil que si aplica a una edicion (alergias, restricciones,
 * equipamiento, gustos). Se deja fuera el knowledgeProfile: es contexto largo
 * sobre habitos que, en una edicion, solo agrega presion para reescribir.
 */
export function buildEditSystemPrompt(profile: PerfilParaEditar): string {
  const lista = (xs: string[], vacio: string) => (xs.length > 0 ? xs.join(", ") : vacio);

  let prompt = [
    "Eres un editor de recetas, no un generador.",
    "Recibes una receta que el usuario YA tiene guardada y afinada, y una instrucción de cambio.",
    "Tu trabajo es aplicar ESE cambio y nada más. La receta es del usuario, no tuya:",
    "no es una oportunidad para mejorarla, reescribirla con tu estilo ni hacerla más vistosa.",
    "",
    "Perfil del usuario (respétalo siempre):",
    `- Alergias: ${lista(profile.allergies, "ninguna")} — NUNCA incluir estos ingredientes`,
    `- Restricciones: ${lista(profile.restrictions, "ninguna")}`,
    `- No le gusta: ${lista(profile.dislikedIngredients, "ninguno")}`,
    `- Le encanta: ${lista(profile.lovedIngredients, "ninguno")}`,
    `- Equipo disponible: ${lista(profile.equipment, "utensilios básicos")}`,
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
 * Pide la receta COMPLETA ya modificada, no un patch parcial: un patch es
 * ambiguo en los arreglos (¿tres pasos son los unicos o los que cambiaron?) y
 * obligaria a un esquema nuevo. Reutilizar generatedRecipeSchema, que ya esta
 * probado, y dejar que la seguridad venga del diff que confirma el usuario.
 *
 * Los pasos van numerados aparte del JSON: sin un ancla visible el modelo no
 * tiene a que "volver" para devolver identico lo que no cambia.
 */
export function buildAdjustPrompt(recipe: RecipeParaAjustar, instruction: string): string {
  const pasosNumerados = recipe.steps.map((p, i) => `${i + 1}. ${p}`).join("\n");

  return [
    "Receta actual del usuario:",
    "",
    JSON.stringify(recipe, null, 2),
    "",
    "Sus pasos, numerados:",
    pasosNumerados,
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

export interface ResultadoAjuste {
  recipe: GeneratedRecipe;
}

export async function adjustRecipe(
  recipe: RecipeParaAjustar,
  instruction: string,
): Promise<ResultadoAjuste> {
  const profile = await prisma.userProfile.findUnique({ where: { id: "main" } });

  const rawProfile = profile ?? {
    allergies: [], restrictions: [], dislikedIngredients: [],
    lovedIngredients: [], equipment: [], defaultServings: 2,
  };

  // El perfil importa aqui tanto como al generar: "ajustala a mi airfryer"
  // funciona porque el prompt ya inyecta el equipamiento del usuario.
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
    // DeepSeek usa temperature 1.0 por defecto. Medido con el mismo ajuste
    // repetido sobre la misma receta, eso daba resultados erraticos: entre
    // 1 y 5 de 5 pasos reescritos de una corrida a otra. Editar es una tarea
    // determinista, no creativa.
    temperature: 0.2,
  });

  await prisma.aiGeneration.create({
    data: {
      provider: "deepseek",
      model: process.env.DEEPSEEK_MODEL ?? "deepseek-chat",
      promptTokens: response.usage?.prompt_tokens,
      completionTokens: response.usage?.completion_tokens,
    },
  });

  const content = response.choices[0]?.message?.content ?? "{}";

  // Si no valida se descarta con un error claro, en vez de intentar arreglar
  // una respuesta rota y terminar guardando algo a medias.
  const parsed = generatedRecipeSchema.safeParse(JSON.parse(content));
  if (!parsed.success) {
    throw new Error("La IA devolvió una receta con formato inválido");
  }

  return { recipe: parsed.data };
}
