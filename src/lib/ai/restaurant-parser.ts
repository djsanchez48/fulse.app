import OpenAI from "openai";
import { prisma } from "@/lib/prisma";
import { parsedRestaurantSchema, type ParsedRestaurant } from "@/types/schemas";

const deepseek = new OpenAI({
  apiKey: process.env.DEEPSEEK_API_KEY,
  baseURL: process.env.DEEPSEEK_BASE_URL ?? "https://api.deepseek.com/v1",
});

// En español a propósito (regla #8): el usuario dicta en español y los campos
// que debe devolver son los de la ficha, que también está en español.
const SYSTEM_PROMPT = `Eres un asistente que ordena notas sueltas sobre restaurantes.

Recibirás una frase dictada o escrita de corrido sobre UN lugar para comer, y la repartirás
en los campos de una ficha. Tu trabajo es REPARTIR, nunca inventar ni completar con lo que
"suele ser":
- Si un dato no está en el texto, déjalo en null. Null es la respuesta correcta y frecuente.
- NO adivines la ciudad a partir de la zona ni al revés. Si dice "El Poblado" y no dice
  "Medellín", la ciudad es null.
- NO inventes direcciones ni números de calle. Si el texto no da una dirección, es null.
- "zone" es el barrio o la zona dentro de la ciudad (El Poblado, Zona G, Chapinero, Polanco).
- "cuisine" es el tipo de comida en una o dos palabras, en minúscula (italiana, sushi,
  parrilla, pizza, peruana).
- "favoriteDish" es qué hay que pedir ahí, tal como lo dijo el usuario.
- "priceRange" solo puede ser "$", "$$" o "$$$". Si el texto no habla de precio, null.
  "barato" es "$", "normal" o "ni caro ni barato" es "$$", "caro" es "$$$".
- "rating" solo si el usuario da una nota del 1 al 10. Acepta decimales (8.5). Si dice
  "me encantó" o "estuvo bien" sin número, es null: eso no es una nota.
- "status" es "visitado" solo si el texto dice que ya fue ("fuimos", "ya fui", "estuvimos",
  "la última vez"). Si habla en futuro o en deseo ("quiero ir", "me recomendaron"), es
  "pendiente". Si no se puede saber, null.
- "notes" es lo que sobra y vale la pena guardar (que hay que reservar, que no tiene parqueadero,
  con quién fue). Si no sobra nada, null. No repitas en notes lo que ya pusiste en otro campo.
- No traduzcas nombres propios ni platos.

Responde ÚNICAMENTE con JSON válido:
{
  "city": string | null,
  "zone": string | null,
  "cuisine": string | null,
  "favoriteDish": string | null,
  "priceRange": "$" | "$$" | "$$$" | null,
  "address": string | null,
  "notes": string | null,
  "status": "visitado" | "pendiente" | null,
  "rating": number | null
}`;

/** What one dictated sentence is allowed to cost us in tokens. */
export const MAX_CAPTURE_LENGTH = 2000;

/**
 * Read a free-text note about a place into the fields of the form.
 *
 * The name is passed in rather than extracted: the place already exists and is
 * already named, and asking the model to confirm a name it was given is a way
 * of inviting it to change one.
 */
export async function parseRestaurant(
  userId: string,
  name: string,
  text: string,
): Promise<ParsedRestaurant> {
  const response = await deepseek.chat.completions.create({
    model: process.env.DEEPSEEK_MODEL ?? "deepseek-chat",
    messages: [
      { role: "system", content: SYSTEM_PROMPT },
      {
        role: "user",
        content: `El lugar se llama "${name}". Esto es lo que se sabe de él:\n\n${text.slice(0, MAX_CAPTURE_LENGTH)}`,
      },
    ],
    response_format: { type: "json_object" },
  });

  const content = response.choices[0]?.message?.content ?? "{}";
  const result = parsedRestaurantSchema.parse(JSON.parse(content));

  // Recorded before returning, like every other paid call: the monthly cap is
  // counted from this table, so a call that does not land here is a call
  // nobody is paying attention to.
  await prisma.aiGeneration.create({
    data: {
      provider: "deepseek",
      model: process.env.DEEPSEEK_MODEL ?? "deepseek-chat",
      promptTokens: response.usage?.prompt_tokens,
      completionTokens: response.usage?.completion_tokens,
      userId,
    },
  });

  return result;
}
