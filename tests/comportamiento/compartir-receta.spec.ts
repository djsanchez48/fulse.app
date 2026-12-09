/**
 * Comportamiento: compartir una receta por link con un amigo.
 *
 * Lo que David pregunto antes de construirlo: "que tan grave puede ser esto
 * para un app si mucha gente empieza a usarlo". De ahi que esto se pruebe por
 * lo que NO debe salir, no solo por lo que sale.
 */
import { describe, it, expect } from "vitest";
import { toPublicRecipe, generateShareToken, shareUrl } from "@/lib/recipes/public-link";

const filaCompleta = {
  title: "Beef Borgoñón",
  description: "Un guiso de res",
  steps: ["Dora la carne"],
  prepTimeMinutes: 20,
  cookTimeMinutes: 40,
  servings: 4,
  tags: ["guiso"],
  caloriesPerServing: 520,
  proteinG: 38,
  carbsG: 18,
  fatG: 30,
  nutriBadges: ["alta_proteina"],
  nutriAnalyzedAt: new Date("2026-12-08"),
  ingredients: [
    { quantity: 500, unit: "g", quantityText: null, note: "para guiso", ingredient: { name: "res" } },
  ],
};

describe("Dado que le mando a un amigo el link de una receta mía", () => {
  it("cuando la abre, entonces ve lo que necesita para cocinarla", () => {
    const publica = toPublicRecipe(filaCompleta);

    expect(publica.title).toBe("Beef Borgoñón");
    expect(publica.steps).toEqual(["Dora la carne"]);
    expect(publica.ingredients).toEqual([
      { name: "res", quantity: 500, unit: "g", quantityText: null, note: "para guiso" },
    ]);
    expect(publica.servings).toBe(4);
  });

  it("cuando la abre, entonces NO ve cuántas veces la cociné ni cómo organizo mi cocina", () => {
    const publica = toPublicRecipe(filaCompleta) as unknown as Record<string, unknown>;

    expect(publica).not.toHaveProperty("cookedCount");
    expect(publica).not.toHaveProperty("lastCookedAt");
    expect(publica).not.toHaveProperty("collections");
    expect(publica).not.toHaveProperty("id");
    expect(publica).not.toHaveProperty("shareToken");
  });

  it("cuando se agregue una columna nueva a la base, entonces no se publica sola", () => {
    // La lista blanca es a proposito: se arma campo por campo.
    const conColumnaNueva = { ...filaCompleta, notasPrivadas: "le puse el doble de vino" };
    const publica = toPublicRecipe(conColumnaNueva) as unknown as Record<string, unknown>;

    expect(publica).not.toHaveProperty("notasPrivadas");
  });
});

describe("Dado que comparto una receta a la que nunca le calculé la nutrición", () => {
  it("cuando mi amigo la abre, entonces no ve ceros que parecerían datos reales", () => {
    const publica = toPublicRecipe({ ...filaCompleta, nutriAnalyzedAt: null });

    expect(publica.caloriesPerServing).toBeNull();
    expect(publica.proteinG).toBeNull();
  });
});

describe("Dado que creo el link para compartir", () => {
  it("cuando se genera el token, entonces no se puede adivinar el de otra receta", () => {
    const tokens = new Set(Array.from({ length: 200 }, () => generateShareToken()));

    expect(tokens.size).toBe(200);
    expect(generateShareToken().length).toBeGreaterThanOrEqual(16);
  });

  it("cuando armo la URL, entonces apunta a la ruta pública de la receta", () => {
    expect(shareUrl("abc123", "https://www.fulse.app")).toBe("https://www.fulse.app/r/abc123");
  });
});
