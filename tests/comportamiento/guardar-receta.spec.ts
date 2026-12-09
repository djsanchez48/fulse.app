/**
 * Comportamiento: guardar una receta del chat.
 *
 * El escenario de la duplicacion existe porque paso de verdad: David termino con
 * dos "Beef Borgonon" en la base por ajustar en el chat y volver a guardar.
 */
import { describe, it, expect } from "vitest";
import { buildSaveRequest, type RecetaParaGuardar } from "@/lib/recipes/save";

const receta: RecetaParaGuardar = {
  title: "Beef Borgoñón",
  description: "Un guiso de res",
  steps: ["Dora la carne", "Añade el vino"],
  prepTimeMinutes: 20,
  cookTimeMinutes: 40,
  servings: 4,
  tags: ["guiso"],
  ingredients: [{ name: "res", quantity: 500, unit: "g" }],
};

describe("Dado que todavía no guardé la receta que me propuso el chat", () => {
  it("cuando le doy guardar, entonces se crea una receta nueva", () => {
    const p = buildSaveRequest({
      recipe: receta, savedRecipeId: null, collectionIds: [], source: "ai",
    });

    expect(p.method).toBe("POST");
    expect(p.url).toBe("/api/recipes");
  });

  it("cuando le doy guardar, entonces viaja la receta completa", () => {
    const p = buildSaveRequest({
      recipe: receta, savedRecipeId: null, collectionIds: [], source: "ai",
    });

    expect(p.body.title).toBe("Beef Borgoñón");
    expect(p.body.steps).toEqual(["Dora la carne", "Añade el vino"]);
    expect(p.body.ingredients).toEqual([
      { name: "res", quantity: 500, unit: "g", quantityText: null, note: null },
    ]);
  });

  it("cuando viene de un borrador, entonces se manda el borrador para cerrarlo", () => {
    const p = buildSaveRequest({
      recipe: receta, savedRecipeId: null, collectionIds: [], source: "ai", draftId: "draft-1",
    });

    expect(p.body.draftId).toBe("draft-1");
  });
});

describe("Dado que ya guardé la receta y después le pedí un ajuste en el chat", () => {
  it("cuando le doy guardar otra vez, entonces ACTUALIZA esa receta y no crea otra", () => {
    const p = buildSaveRequest({
      recipe: { ...receta, title: "Beef Borgoñón sin panceta" },
      savedRecipeId: "receta-42", collectionIds: [], source: "ai",
    });

    expect(p.method).toBe("PATCH");
    expect(p.url).toBe("/api/recipes/receta-42");
  });

  it("cuando no vuelvo a elegir colecciones, entonces NO se tocan las que ya tiene", () => {
    // El sheet de colecciones siempre abre en blanco. Si mandáramos la lista
    // vacía, el PATCH borraría y recrearía: la receta perdería sus colecciones.
    const p = buildSaveRequest({
      recipe: receta, savedRecipeId: "receta-42", collectionIds: [], source: "ai",
    });

    expect(p.body).not.toHaveProperty("collectionIds");
  });

  it("cuando sí elijo colecciones, entonces esas sí se guardan", () => {
    const p = buildSaveRequest({
      recipe: receta, savedRecipeId: "receta-42", collectionIds: ["col-1"], source: "ai",
    });

    expect(p.body.collectionIds).toEqual(["col-1"]);
  });
});

describe("Dado que guardo una receta nueva sin elegir colecciones", () => {
  it("entonces sí se manda la lista vacía, porque no hay nada que perder", () => {
    const p = buildSaveRequest({
      recipe: receta, savedRecipeId: null, collectionIds: [], source: "ai",
    });

    expect(p.body.collectionIds).toEqual([]);
  });
});
