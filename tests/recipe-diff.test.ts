import { describe, it, expect } from "vitest";
import { diffRecipes, type RecipeComparable, type DiffIngredient } from "@/lib/recipes/diff";

const ing = (name: string, over: Partial<DiffIngredient> = {}): DiffIngredient => ({
  name, quantity: null, unit: null, quantityText: null, note: null, ...over,
});

const base = (over: Partial<RecipeComparable> = {}): RecipeComparable => ({
  title: "Pasta al pesto",
  description: "Rica y rápida",
  prepTimeMinutes: 10,
  cookTimeMinutes: 15,
  servings: 2,
  tags: ["italiana"],
  steps: ["Hervir el agua", "Cocinar la pasta", "Mezclar con pesto"],
  ingredients: [ing("pasta", { quantity: 200, unit: "g" }), ing("sal", { quantityText: "al gusto" })],
  ...over,
});

describe("diffRecipes — no changes", () => {
  it("detects that nothing changed", () => {
    const d = diffRecipes(base(), base());
    expect(d.unchanged).toBe(true);
    expect(d.fields).toHaveLength(0);
    expect(d.steps).toHaveLength(0);
    expect(d.ingredients).toHaveLength(0);
  });
});

describe("diffRecipes — simple fields", () => {
  it("detects a title change", () => {
    const d = diffRecipes(base(), base({ title: "Pasta al pesto sin gluten" }));
    expect(d.fields).toEqual([
      { field: "diff.field.title", before: "Pasta al pesto", after: "Pasta al pesto sin gluten" },
    ]);
    expect(d.unchanged).toBe(false);
  });

  it("detects servings and time changes", () => {
    const d = diffRecipes(base(), base({ servings: 4, cookTimeMinutes: 25 }));
    const fields = d.fields.map((c) => c.field);
    expect(fields).toContain("diff.field.servings");
    expect(fields).toContain("diff.field.cook_time");
  });

  it("shows a dash when a field becomes empty", () => {
    const d = diffRecipes(base(), base({ description: null }));
    expect(d.fields[0]).toEqual({ field: "diff.field.description", before: "Rica y rápida", after: "—" });
  });
});

describe("diffRecipes — steps", () => {
  it("detects a modified step", () => {
    const d = diffRecipes(base(), base({
      steps: ["Hervir el agua", "Cocinar la pasta 8 minutos", "Mezclar con pesto"],
    }));
    expect(d.steps).toEqual([
      { type: "modified", number: 2, before: "Cocinar la pasta", after: "Cocinar la pasta 8 minutos" },
    ]);
  });

  it("detects a step added at the end", () => {
    const d = diffRecipes(base(), base({
      steps: [...base().steps, "Servir caliente"],
    }));
    expect(d.steps).toEqual([{ type: "added", number: 4, after: "Servir caliente" }]);
  });

  it("detects a removed step", () => {
    const d = diffRecipes(base(), base({ steps: ["Hervir el agua", "Cocinar la pasta"] }));
    expect(d.steps).toEqual([{ type: "removed", number: 3, before: "Mezclar con pesto" }]);
  });
});

describe("diffRecipes — ingredients", () => {
  it("detects one added", () => {
    const d = diffRecipes(base(), base({
      ingredients: [...base().ingredients, ing("albahaca", { quantity: 20, unit: "g" })],
    }));
    expect(d.ingredients).toEqual([
      { type: "added", name: "albahaca", after: "20 g" },
    ]);
  });

  it("detects one removed", () => {
    const d = diffRecipes(base(), base({
      ingredients: [ing("pasta", { quantity: 200, unit: "g" })],
    }));
    expect(d.ingredients).toEqual([
      { type: "removed", name: "sal", before: "al gusto" },
    ]);
  });

  it("detects a quantity change", () => {
    const d = diffRecipes(base(), base({
      ingredients: [ing("pasta", { quantity: 400, unit: "g" }), ing("sal", { quantityText: "al gusto" })],
    }));
    expect(d.ingredients).toEqual([
      { type: "modified", name: "pasta", before: "200 g", after: "400 g" },
    ]);
  });

  it("matches by name even when case or punctuation changes", () => {
    const d = diffRecipes(base(), base({
      ingredients: [ing("PASTA", { quantity: 200, unit: "g" }), ing("sal", { quantityText: "al gusto" })],
    }));
    expect(d.ingredients).toHaveLength(0);
  });

  it("detects a note added to the ingredient", () => {
    const d = diffRecipes(base(), base({
      ingredients: [ing("pasta", { quantity: 200, unit: "g", note: "sin gluten" }), ing("sal", { quantityText: "al gusto" })],
    }));
    expect(d.ingredients[0]).toEqual({
      type: "modified", name: "pasta", before: "200 g", after: "200 g (sin gluten)",
    });
  });
});

describe("diffRecipes — real case: doubling the servings", () => {
  it("reports servings and quantities, not the steps", () => {
    const d = diffRecipes(base(), base({
      servings: 4,
      ingredients: [ing("pasta", { quantity: 400, unit: "g" }), ing("sal", { quantityText: "al gusto" })],
    }));
    expect(d.fields.map((c) => c.field)).toEqual(["diff.field.servings"]);
    expect(d.steps).toHaveLength(0);
    expect(d.ingredients).toHaveLength(1);
  });
});
