export interface ShareableIngredient {
  quantity: number | null;
  unit: string | null;
  quantityText: string | null;
  note: string | null;
  ingredient: { name: string };
}

export interface ShareableRecipe {
  title: string;
  description: string | null;
  steps: string[];
  prepTimeMinutes: number | null;
  cookTimeMinutes: number | null;
  servings: number | null;
  ingredients: ShareableIngredient[];
}

/**
 * Quantity already scaled to the servings currently on screen. It lives here —
 * and not in the page — so the shared text and what the user sees cannot drift
 * apart.
 */
export function formatScaledQuantity(ing: ShareableIngredient, factor: number): string {
  // `quantity` wins over `quantityText`. The generator fills both columns
  // (quantity: 400 + quantityText: "400 g"), and looking at the text first meant
  // scaling never ran: the servings selector did nothing at all.
  // The PRD contract is that quantityText is only for the non-scalable.
  if (ing.quantity != null) {
    const scaled = ing.quantity * factor;
    const formatted = Number.isInteger(scaled) ? scaled.toString() : scaled.toFixed(1);
    return `${formatted}${ing.unit ? ` ${ing.unit}` : ""}`;
  }
  return ing.quantityText ?? "";
}

function ingredientLine(ing: ShareableIngredient, factor: number): string {
  const name = ing.ingredient.name;
  let base: string;

  if (ing.quantity != null) {
    // "200 g de pollo"
    base = `${formatScaledQuantity(ing, factor)} de ${name}`;
  } else if (ing.quantityText) {
    // "sal — al gusto", not "al gusto de sal"
    base = `${name} — ${ing.quantityText}`;
  } else {
    base = name;
  }

  return ing.note ? `• ${base} (${ing.note})` : `• ${base}`;
}

/**
 * Plain text of the recipe, for sharing. The asterisks are WhatsApp's bold
 * markup, which is the destination this function exists for; elsewhere they show
 * up literally.
 *
 * `servings` is what the user has on screen, not what the recipe stores: you
 * share what you are looking at.
 */
export function buildShareText(recipe: ShareableRecipe, servings: number): string {
  const factor = recipe.servings ? servings / recipe.servings : 1;
  const totalTime = (recipe.prepTimeMinutes ?? 0) + (recipe.cookTimeMinutes ?? 0);

  const parts: string[] = [`*${recipe.title}*`];

  if (recipe.description) parts.push(recipe.description);

  const meta: string[] = [];
  if (servings > 0) meta.push(`🍽 ${servings} ${servings === 1 ? "porción" : "porciones"}`);
  if (totalTime > 0) meta.push(`⏱ ${totalTime} min`);
  if (meta.length) parts.push(meta.join(" · "));

  if (recipe.ingredients.length) {
    parts.push(["*Ingredientes*", ...recipe.ingredients.map((i) => ingredientLine(i, factor))].join("\n"));
  }

  if (recipe.steps.length) {
    parts.push(["*Preparación*", ...recipe.steps.map((s, i) => `${i + 1}. ${s}`)].join("\n"));
  }

  parts.push("— Compartido desde Fulse");

  return parts.join("\n\n");
}

/**
 * Practical limit for the wa.me fallback. 2000 (the old IE guidance) falls
 * short: a normal recipe produces ~2,200 characters once encoded and would end
 * up in the clipboard instead of in WhatsApp. Chrome handles ~32k and Safari
 * more; 8000 leaves plenty of room without risking the OS truncating the URL
 * when handing it to the WhatsApp app.
 */
export const WA_URL_SAFE_LENGTH = 8000;

export function whatsappUrl(text: string): string {
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

export function fitsInWhatsappUrl(text: string): boolean {
  return whatsappUrl(text).length <= WA_URL_SAFE_LENGTH;
}
