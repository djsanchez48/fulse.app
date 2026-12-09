/**
 * Decides HOW a recipe from the chat gets saved: create a new one, or update the
 * one already saved in this thread.
 *
 * It lives here rather than inside the component because this is the rule that
 * broke once: handleSave always did a POST, so adjusting an already-saved recipe
 * and saving again created a second recipe (the two Beef Borgonon in the
 * database). Pulling it into a pure function makes the behaviour testable
 * without mounting the page.
 */

export interface SaveableIngredient {
  name: string;
  quantity?: number | null;
  unit?: string | null;
  quantityText?: string | null;
  note?: string | null;
}

export interface SaveableRecipe {
  title: string;
  description?: string | null;
  steps: string[];
  prepTimeMinutes?: number | null;
  cookTimeMinutes?: number | null;
  servings?: number | null;
  tags?: string[];
  ingredients: SaveableIngredient[];
}

export interface SaveRequest {
  method: "POST" | "PATCH";
  url: string;
  body: Record<string, unknown>;
}

export function buildSaveRequest(opts: {
  recipe: SaveableRecipe;
  /** Id of the recipe already saved in this chat thread, or null if not saved yet. */
  savedRecipeId: string | null;
  collectionIds: string[];
  source: string;
  draftId?: string | null;
}): SaveRequest {
  const { recipe, savedRecipeId, collectionIds, source, draftId } = opts;
  const isUpdate = savedRecipeId !== null;

  const body: Record<string, unknown> = {
    title: recipe.title,
    description: recipe.description ?? null,
    steps: recipe.steps,
    prepTimeMinutes: recipe.prepTimeMinutes ?? null,
    cookTimeMinutes: recipe.cookTimeMinutes ?? null,
    servings: recipe.servings ?? null,
    tags: recipe.tags ?? [],
    ingredients: recipe.ingredients.map((ing) => ({
      name: ing.name,
      quantity: ing.quantity ?? null,
      unit: ing.unit ?? null,
      quantityText: ing.quantityText ?? null,
      note: ing.note ?? null,
    })),
    source,
  };

  // When updating, an empty list does NOT mean "drop its collections": the
  // sheet always opens blank. PATCH deletes and recreates collections whenever
  // it receives the field, so an empty list is omitted to avoid losing them.
  if (collectionIds.length > 0 || !isUpdate) {
    body.collectionIds = collectionIds;
  }
  if (draftId) {
    body.draftId = draftId;
  }

  return isUpdate
    ? { method: "PATCH", url: `/api/recipes/${savedRecipeId}`, body }
    : { method: "POST", url: "/api/recipes", body };
}
