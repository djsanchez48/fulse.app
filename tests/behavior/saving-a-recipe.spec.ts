/**
 * Behaviour: saving a recipe from the chat.
 *
 * The duplication scenario exists because it actually happened: David ended up
 * with two "Beef Borgonon" rows after adjusting in the chat and saving again.
 */
import { describe, it, expect } from "vitest";
import { buildSaveRequest, type SaveableRecipe } from "@/lib/recipes/save";

const recipe: SaveableRecipe = {
  title: "Beef Borgoñón",
  description: "A beef stew",
  steps: ["Brown the meat", "Add the wine"],
  prepTimeMinutes: 20,
  cookTimeMinutes: 40,
  servings: 4,
  tags: ["stew"],
  ingredients: [{ name: "beef", quantity: 500, unit: "g" }],
};

describe("Given I have not saved the recipe the chat proposed yet", () => {
  it("when I hit save, then a new recipe is created", () => {
    const req = buildSaveRequest({
      recipe, savedRecipeId: null, collectionIds: [], source: "ai",
    });

    expect(req.method).toBe("POST");
    expect(req.url).toBe("/api/recipes");
  });

  it("when I hit save, then the whole recipe travels with it", () => {
    const req = buildSaveRequest({
      recipe, savedRecipeId: null, collectionIds: [], source: "ai",
    });

    expect(req.body.title).toBe("Beef Borgoñón");
    expect(req.body.steps).toEqual(["Brown the meat", "Add the wine"]);
    expect(req.body.ingredients).toEqual([
      { name: "beef", quantity: 500, unit: "g", quantityText: null, note: null },
    ]);
  });

  it("when it came from a draft, then the draft is sent so it can be closed", () => {
    const req = buildSaveRequest({
      recipe, savedRecipeId: null, collectionIds: [], source: "ai", draftId: "draft-1",
    });

    expect(req.body.draftId).toBe("draft-1");
  });

  it("when I pick no collections, then the empty list is still sent — nothing to lose", () => {
    const req = buildSaveRequest({
      recipe, savedRecipeId: null, collectionIds: [], source: "ai",
    });

    expect(req.body.collectionIds).toEqual([]);
  });
});

describe("Given I already saved the recipe and then asked the chat for an adjustment", () => {
  it("when I hit save again, then it UPDATES that recipe instead of creating another", () => {
    const req = buildSaveRequest({
      recipe: { ...recipe, title: "Beef Borgoñón without pancetta" },
      savedRecipeId: "recipe-42", collectionIds: [], source: "ai",
    });

    expect(req.method).toBe("PATCH");
    expect(req.url).toBe("/api/recipes/recipe-42");
  });

  it("when I do not pick collections again, then the ones it already has are left alone", () => {
    // The collection sheet always opens blank. Sending an empty list would make
    // PATCH delete and recreate: the recipe would lose its collections.
    const req = buildSaveRequest({
      recipe, savedRecipeId: "recipe-42", collectionIds: [], source: "ai",
    });

    expect(req.body).not.toHaveProperty("collectionIds");
  });

  it("when I do pick collections, then those are saved", () => {
    const req = buildSaveRequest({
      recipe, savedRecipeId: "recipe-42", collectionIds: ["col-1"], source: "ai",
    });

    expect(req.body.collectionIds).toEqual(["col-1"]);
  });
});
