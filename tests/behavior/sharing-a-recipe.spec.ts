/**
 * Behaviour: sharing a recipe with a friend through a link.
 *
 * What David asked before it was built: "how bad can this be for an app if lots
 * of people start using it". Hence this is tested by what must NOT get out, not
 * only by what does.
 */
import { describe, it, expect } from "vitest";
import { toPublicRecipe, generateShareToken, shareUrl } from "@/lib/recipes/public-link";

const fullRow = {
  title: "Beef Borgoñón",
  description: "A beef stew",
  steps: ["Brown the meat"],
  prepTimeMinutes: 20,
  cookTimeMinutes: 40,
  servings: 4,
  tags: ["stew"],
  caloriesPerServing: 520,
  proteinG: 38,
  carbsG: 18,
  fatG: 30,
  nutriBadges: ["alta_proteina"],
  nutriAnalyzedAt: new Date("2026-12-08"),
  ingredients: [
    { quantity: 500, unit: "g", quantityText: null, note: "for stew", ingredient: { name: "beef" } },
  ],
};

describe("Given I send a friend the link to a recipe of mine", () => {
  it("when they open it, then they see what they need to cook it", () => {
    const published = toPublicRecipe(fullRow);

    expect(published.title).toBe("Beef Borgoñón");
    expect(published.steps).toEqual(["Brown the meat"]);
    expect(published.ingredients).toEqual([
      { name: "beef", quantity: 500, unit: "g", quantityText: null, note: "for stew" },
    ]);
    expect(published.servings).toBe(4);
  });

  it("when they open it, then they do NOT see how often I cooked it or how I organise my kitchen", () => {
    const published = toPublicRecipe(fullRow) as unknown as Record<string, unknown>;

    expect(published).not.toHaveProperty("cookedCount");
    expect(published).not.toHaveProperty("lastCookedAt");
    expect(published).not.toHaveProperty("collections");
    expect(published).not.toHaveProperty("id");
    expect(published).not.toHaveProperty("shareToken");
  });

  it("when a new column is added to the database, then it is not published by itself", () => {
    // The allowlist is deliberate: it is built field by field.
    const withNewColumn = { ...fullRow, privateNotes: "I used twice the wine" };
    const published = toPublicRecipe(withNewColumn) as unknown as Record<string, unknown>;

    expect(published).not.toHaveProperty("privateNotes");
  });
});

describe("Given I share a recipe whose nutrition I never calculated", () => {
  it("when my friend opens it, then they do not see zeros that would look like real data", () => {
    const published = toPublicRecipe({ ...fullRow, nutriAnalyzedAt: null });

    expect(published.caloriesPerServing).toBeNull();
    expect(published.proteinG).toBeNull();
  });
});

describe("Given I create the share link", () => {
  it("when the token is generated, then another recipe's token cannot be guessed", () => {
    const tokens = new Set(Array.from({ length: 200 }, () => generateShareToken()));

    expect(tokens.size).toBe(200);
    expect(generateShareToken().length).toBeGreaterThanOrEqual(16);
  });

  it("when I build the URL, then it points at the recipe's public route", () => {
    expect(shareUrl("abc123", "https://www.fulse.app")).toBe("https://www.fulse.app/r/abc123");
  });
});
