import { describe, it, expect } from "vitest";
import { formatScaledQuantity, type ShareableIngredient } from "@/lib/recipes/share";

const ing = (over: Partial<ShareableIngredient> & { name: string }): ShareableIngredient => ({
  quantity: null, unit: null, quantityText: null, note: null,
  ...over,
  ingredient: { name: over.name },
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
