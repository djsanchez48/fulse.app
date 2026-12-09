import { randomBytes } from "node:crypto";

/**
 * 128 bits of entropy in base64url (~22 characters). The recipe id is never
 * used: cuids are enumerable by creation time, this token is not.
 */
export function generateShareToken(): string {
  return randomBytes(16).toString("base64url");
}

export function shareUrl(token: string, origin: string): string {
  return `${origin.replace(/\/$/, "")}/r/${token}`;
}

export interface PublicIngredient {
  name: string;
  quantity: number | null;
  unit: string | null;
  quantityText: string | null;
  note: string | null;
}

export interface PublicRecipe {
  title: string;
  description: string | null;
  steps: string[];
  ingredients: PublicIngredient[];
  prepTimeMinutes: number | null;
  cookTimeMinutes: number | null;
  servings: number | null;
  tags: string[];
  caloriesPerServing: number | null;
  proteinG: number | null;
  carbsG: number | null;
  fatG: number | null;
  nutriBadges: string[];
}

interface RecipeRow {
  title: string;
  description: string | null;
  steps: string[];
  prepTimeMinutes: number | null;
  cookTimeMinutes: number | null;
  servings: number | null;
  tags: string[];
  caloriesPerServing: number | null;
  proteinG: number | null;
  carbsG: number | null;
  fatG: number | null;
  nutriBadges: string[];
  nutriAnalyzedAt: Date | null;
  ingredients: {
    quantity: number | null;
    unit: string | null;
    quantityText: string | null;
    note: string | null;
    ingredient: { name: string };
  }[];
}

/**
 * Allowlist: built field by field on purpose. Returning the Prisma record would
 * leak cookedCount, lastCookedAt, the collections and the ids — how often you
 * cooked something and how you organise your kitchen are none of the business of
 * whoever opens the link — and any column added later would publish itself.
 */
export function toPublicRecipe(recipe: RecipeRow): PublicRecipe {
  const analizada = recipe.nutriAnalyzedAt !== null;

  return {
    title: recipe.title,
    description: recipe.description,
    steps: recipe.steps,
    ingredients: recipe.ingredients.map((ri) => ({
      name: ri.ingredient.name,
      quantity: ri.quantity,
      unit: ri.unit,
      quantityText: ri.quantityText,
      note: ri.note,
    })),
    prepTimeMinutes: recipe.prepTimeMinutes,
    cookTimeMinutes: recipe.cookTimeMinutes,
    servings: recipe.servings,
    tags: recipe.tags,
    // Nutrition only if it was actually computed; otherwise these would be
    // misleading zeros.
    caloriesPerServing: analizada ? recipe.caloriesPerServing : null,
    proteinG: analizada ? recipe.proteinG : null,
    carbsG: analizada ? recipe.carbsG : null,
    fatG: analizada ? recipe.fatG : null,
    nutriBadges: analizada ? recipe.nutriBadges : [],
  };
}
