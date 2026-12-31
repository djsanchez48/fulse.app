import OpenAI from "openai";
import { prisma } from "@/lib/prisma";
import {
  parsedRestaurantSchema,
  parsedNewRestaurantSchema,
  type ParsedRestaurant,
  type ParsedNewRestaurant,
} from "@/types/schemas";

const deepseek = new OpenAI({
  apiKey: process.env.DEEPSEEK_API_KEY,
  baseURL: process.env.DEEPSEEK_BASE_URL ?? "https://api.deepseek.com/v1",
});

// En español a propósito (regla #8): el usuario dicta en español y los campos
// que debe devolver son los de la ficha, que también está en español.
const FIELD_RULES = `- Si un dato no está en el texto, déjalo en null. Null es la respuesta correcta y frecuente.
- NO adivines la ciudad a partir de la zona ni al revés. Si dice "El Poblado" y no dice
  "Medellín", la ciudad es null.
- NO inventes direcciones ni números de calle. Si el texto no da una dirección, es null.
- En Colombia las direcciones son NÚMEROS: escribilas con dígitos, nunca en letras.
  "calle sesenta y cuatro con carrera cuarta" → "Calle 64 con Carrera 4".
  "sesenta y cuatro con cuarta" → "64 con 4". "diez a veintidós" → "10a-22".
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
- No traduzcas nombres propios ni platos.`;

const JSON_FIELDS = `  "city": string | null,
  "zone": string | null,
  "cuisine": string | null,
  "favoriteDish": string | null,
  "priceRange": "$" | "$$" | "$$$" | null,
  "address": string | null,
  "notes": string | null,
  "status": "visitado" | "pendiente" | null,
  "rating": number | null`;

const SYSTEM_PROMPT = `Eres un asistente que ordena notas sueltas sobre restaurantes.

Recibirás una frase dictada o escrita de corrido sobre UN lugar para comer, y la repartirás
en los campos de una ficha. Tu trabajo es REPARTIR, nunca inventar ni completar con lo que
"suele ser":
${FIELD_RULES}

Responde ÚNICAMENTE con JSON válido:
{
${JSON_FIELDS}
}`;

// El mismo trabajo, pero para un lugar que todavía no existe: acá el nombre
// también hay que sacarlo de la frase, porque nadie lo escribió.
const NEW_PLACE_PROMPT = `Eres un asistente que ordena notas sueltas sobre restaurantes.

Recibirás una frase dictada de corrido sobre UN lugar para comer que la persona quiere
agregar a su lista. Tu trabajo es REPARTIR lo que dijo en los campos de una ficha, nunca
inventar ni completar con lo que "suele ser":
- "name" es el nombre del lugar, tal como lo dijo, sin la ciudad ni la zona pegadas
  ("Carmen, en el Poblado" → "Carmen"). Casi siempre es lo primero que dice.
- NO inventes un nombre a partir del tipo de comida ni del lugar: "un italiano en el
  Poblado" no se llama "Italiano", y "ese sushi de la 10" no se llama "Sushi". Si no se
  alcanza a saber cómo se llama, "name" es null. Null es mejor que un nombre inventado:
  sin nombre no se crea nada y la persona lo escribe a mano.
${FIELD_RULES}

Responde ÚNICAMENTE con JSON válido:
{
  "name": string | null,
${JSON_FIELDS}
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
  const content = await ask(
    userId,
    SYSTEM_PROMPT,
    `El lugar se llama "${name}". Esto es lo que se sabe de él:\n\n${clip(text)}`,
  );
  return parsedRestaurantSchema.parse(JSON.parse(content));
}

/**
 * The same, for a place that is not in the list yet.
 *
 * Here the name has to be found too, and the model is told that failing to
 * find it is allowed: a dictation that comes back without a name creates
 * nothing, which is far better than a list full of places called "Italiano".
 */
export async function parseNewRestaurant(
  userId: string,
  text: string,
): Promise<ParsedNewRestaurant> {
  const content = await ask(
    userId,
    NEW_PLACE_PROMPT,
    `Esto es lo que dijo sobre el lugar:\n\n${clip(text)}`,
  );
  return parsedNewRestaurantSchema.parse(JSON.parse(content));
}

const clip = (text: string) => text.slice(0, MAX_CAPTURE_LENGTH);

/**
 * One paid call, and the row that records it.
 *
 * The row is written before the answer is returned, like every other paid
 * call: the monthly cap is counted from that table, so a call that does not
 * land there is a call nobody is paying attention to.
 */
async function ask(userId: string, system: string, user: string): Promise<string> {
  const model = process.env.DEEPSEEK_MODEL ?? "deepseek-chat";
  const response = await deepseek.chat.completions.create({
    model,
    messages: [
      { role: "system", content: system },
      { role: "user", content: user },
    ],
    response_format: { type: "json_object" },
  });

  await prisma.aiGeneration.create({
    data: {
      provider: "deepseek",
      model,
      promptTokens: response.usage?.prompt_tokens,
      completionTokens: response.usage?.completion_tokens,
      userId,
    },
  });

  return response.choices[0]?.message?.content ?? "{}";
}
