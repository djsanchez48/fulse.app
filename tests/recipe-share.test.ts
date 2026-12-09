import { describe, it, expect } from "vitest";
import {
  buildShareText,
  formatScaledQuantity,
  whatsappUrl,
  fitsInWhatsappUrl,
  type ShareableIngredient,
  type ShareableRecipe,
} from "@/lib/recipes/share";

const ing = (over: Partial<ShareableIngredient> & { name: string }): ShareableIngredient => ({
  quantity: null, unit: null, quantityText: null, note: null,
  ...over,
  ingredient: { name: over.name },
});

const recipe = (over: Partial<ShareableRecipe> = {}): ShareableRecipe => ({
  title: "Bowl proteico",
  description: "Rápido y alto en proteína.",
  steps: ["Cocinar el pollo.", "Servir."],
  prepTimeMinutes: 10,
  cookTimeMinutes: 15,
  servings: 2,
  ingredients: [
    ing({ name: "pollo", quantity: 200, unit: "g" }),
    ing({ name: "sal", quantityText: "al gusto" }),
  ],
  ...over,
});

describe("formatScaledQuantity", () => {
  it("scales numeric quantities", () => {
    expect(formatScaledQuantity(ing({ name: "pollo", quantity: 200, unit: "g" }), 2)).toBe("400 g");
  });

  it("does not scale text quantities", () => {
    expect(formatScaledQuantity(ing({ name: "sal", quantityText: "al gusto" }), 3)).toBe("al gusto");
  });

  it("rounds to one decimal when it is not a whole number", () => {
    expect(formatScaledQuantity(ing({ name: "harina", quantity: 1, unit: "taza" }), 1.5)).toBe("1.5 taza");
  });

  it("returns empty when there is no quantity", () => {
    expect(formatScaledQuantity(ing({ name: "perejil" }), 2)).toBe("");
  });

  it("still scales when the generator also filled quantityText (real case in the DB)", () => {
    // The generator stores quantity: 400 AND quantityText: "400 g". If the text
    // is read first, scaling never runs and the servings selector does nothing.
    const real = ing({ name: "pollo", quantity: 400, unit: "g", quantityText: "400 g" });
    expect(formatScaledQuantity(real, 2)).toBe("800 g");
    expect(formatScaledQuantity(real, 0.5)).toBe("200 g");
  });
});

describe("buildShareText", () => {
  it("includes title, ingredients and numbered steps", () => {
    const txt = buildShareText(recipe(), 2);
    expect(txt).toContain("*Bowl proteico*");
    expect(txt).toContain("• 200 g de pollo");
    expect(txt).toContain("1. Cocinar el pollo.");
    expect(txt).toContain("2. Servir.");
  });

  it("scales ingredients to the servings on screen, not the recipe's own", () => {
    const txt = buildShareText(recipe(), 4); // recipe base = 2 porciones
    expect(txt).toContain("400 g de pollo");
    expect(txt).toContain("4 porciones");
  });

  it("uses the singular for a single serving", () => {
    expect(buildShareText(recipe(), 1)).toContain("1 porción");
  });

  it("adds prep + cook into the total time", () => {
    expect(buildShareText(recipe(), 2)).toContain("25 min");
  });

  it("omits the description when there is none", () => {
    const txt = buildShareText(recipe({ description: null }), 2);
    expect(txt).not.toContain("Rápido");
    expect(txt).toContain("*Bowl proteico*");
  });

  it("omits the time when no times are set", () => {
    const txt = buildShareText(recipe({ prepTimeMinutes: null, cookTimeMinutes: null }), 2);
    expect(txt).not.toContain("min");
  });

  it("puts the text quantity after the name, not before", () => {
    const txt = buildShareText(recipe(), 2);
    expect(txt).toContain("• sal — al gusto");
    expect(txt).not.toContain("al gusto de sal");
  });

  it("lists the ingredient alone, without quantity, when it has none", () => {
    const txt = buildShareText(recipe({ ingredients: [ing({ name: "perejil" })] }), 2);
    expect(txt).toContain("• perejil");
  });

  it("includes the ingredient note in parentheses", () => {
    const txt = buildShareText(recipe({ ingredients: [ing({ name: "ajo", quantity: 2, note: "picado" })] }), 2);
    expect(txt).toContain("• 2 de ajo (picado)");
  });

  it("does not blow up on a recipe with no ingredients or steps", () => {
    const txt = buildShareText(recipe({ ingredients: [], steps: [] }), 2);
    expect(txt).toContain("*Bowl proteico*");
    expect(txt).not.toContain("*Ingredientes*");
    expect(txt).not.toContain("*Preparación*");
  });

  it("closes with the signature", () => {
    expect(buildShareText(recipe(), 2).trim().endsWith("— Compartido desde Fulse")).toBe(true);
  });
});

describe("whatsappUrl / fitsInWhatsappUrl", () => {
  it("encodes the text into the URL", () => {
    expect(whatsappUrl("hola mundo")).toBe("https://wa.me/?text=hola%20mundo");
  });

  it("accepts a normal recipe", () => {
    expect(fitsInWhatsappUrl(buildShareText(recipe(), 2))).toBe(true);
  });

  it("accepts a long accented recipe (the case that failed under the old 2000 limit)", () => {
    const longRecipe = recipe({
      steps: Array.from({ length: 12 }, (_, i) => `Paso ${i + 1}: cocción con acentuación y ñ, bastante descriptivo.`),
      ingredients: Array.from({ length: 15 }, (_, i) => ing({ name: `ingrediente número ${i}`, quantity: 100, unit: "g" })),
    });
    const text = buildShareText(longRecipe, 2);
    expect(text.length).toBeGreaterThan(900);
    expect(fitsInWhatsappUrl(text)).toBe(true);
  });

  it("rejects text that does not fit in a URL", () => {
    expect(fitsInWhatsappUrl("x".repeat(9000))).toBe(false);
  });
});
