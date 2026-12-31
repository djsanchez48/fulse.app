import { z } from "zod";

export const recipeIngredientSchema = z.object({
  name: z.string().min(1),
  quantity: z.number().nullable(),
  unit: z.string().nullable(),
  quantityText: z.string().nullable(),
  note: z.string().nullable(),
});

export const generatedRecipeSchema = z.object({
  title: z.string().min(1, "api_error.title_required"),
  description: z.string(),
  prepTimeMinutes: z.number().int().min(0),
  cookTimeMinutes: z.number().int().min(0),
  servings: z.number().int().min(1),
  tags: z.array(z.string()),
  ingredients: z
    .array(recipeIngredientSchema)
    .min(1, "api_error.ingredients_required"),
  steps: z.array(z.string().min(1)).min(1, "api_error.steps_required"),
  nutrition: z.object({
    caloriesPerServing: z.number().int().min(0),
    proteinG: z.number().min(0),
    carbsG: z.number().min(0),
    fatG: z.number().min(0),
  }).optional(),
  nutriBadges: z.array(z.string()).optional(),
  profileHints: z.array(z.object({
    type: z.enum(["disliked_ingredient", "loved_ingredient", "equipment", "possible_allergy"]),
    value: z.string(),
    evidence: z.string(),
  })).optional(),
});

export const parsedRecipeSchema = z.object({
  title: z.string(),
  description: z.string().nullable(),
  prepTimeMinutes: z.number().int().nullable(),
  cookTimeMinutes: z.number().int().nullable(),
  servings: z.number().int().nullable(),
  tags: z.array(z.string()),
  ingredients: z.array(recipeIngredientSchema),
  steps: z.array(z.string()),
});

export const parsedRecipeResultSchema = z.object({
  isRecipe: z.boolean(),
  confidence: z.enum(["high", "medium", "low"]),
  recipe: parsedRecipeSchema.nullable(),
  warnings: z.array(z.string()),
});

export type GeneratedRecipe = z.infer<typeof generatedRecipeSchema>;
export type ParsedRecipe = z.infer<typeof parsedRecipeSchema>;
export type ParsedRecipeResult = z.infer<typeof parsedRecipeResultSchema>;
export type RecipeIngredient = z.infer<typeof recipeIngredientSchema>;

/**
 * One dictated sentence about a restaurant, read into the fields of the form.
 *
 * Every field `.catch(null)`s: a model that answers a number where a street was
 * expected should cost that one field, not the whole dictation. Null is the
 * honest answer here far more often than it is for a recipe — most sentences
 * do not mention a price range or an address.
 */
const captureText = z.string().trim().nullish().catch(null);

export const parsedRestaurantSchema = z.object({
  city: captureText,
  zone: captureText,
  cuisine: captureText,
  favoriteDish: captureText,
  priceRange: captureText,
  address: captureText,
  notes: captureText,
  status: captureText,
  rating: z
    .preprocess((raw) => {
      if (typeof raw === "string" && raw.trim() !== "") {
        const parsed = Number(raw);
        return Number.isFinite(parsed) ? parsed : null;
      }
      return raw === undefined ? null : raw;
    }, z.number().finite().nullable())
    .catch(null),
});

export type ParsedRestaurant = z.infer<typeof parsedRestaurantSchema>;

/**
 * The same, for a place that does not exist yet: the name has to come out of
 * the sentence too, because nobody typed it. A dictation whose name cannot be
 * found is not turned into a place — see `/api/ai/parse-new-restaurant`.
 */
export const parsedNewRestaurantSchema = parsedRestaurantSchema.extend({
  name: captureText,
});

export type ParsedNewRestaurant = z.infer<typeof parsedNewRestaurantSchema>;
