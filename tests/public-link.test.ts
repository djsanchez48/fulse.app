import { describe, it, expect } from "vitest";
import { generateShareToken, shareUrl, toPublicRecipe } from "@/lib/recipes/public-link";

describe("generateShareToken", () => {
  it("has the length of 128 bits in base64url", () => {
    expect(generateShareToken()).toHaveLength(22);
  });

  it("only uses URL-safe characters", () => {
    for (let i = 0; i < 50; i++) {
      expect(generateShareToken()).toMatch(/^[A-Za-z0-9_-]+$/);
    }
  });

  it("does not repeat", () => {
    const vistos = new Set(Array.from({ length: 1000 }, generateShareToken));
    expect(vistos.size).toBe(1000);
  });
});

describe("shareUrl", () => {
  it("builds the public URL", () => {
    expect(shareUrl("abc123", "https://www.fulse.app")).toBe("https://www.fulse.app/r/abc123");
  });

  it("does not double the origin trailing slash", () => {
    expect(shareUrl("abc123", "https://www.fulse.app/")).toBe("https://www.fulse.app/r/abc123");
  });
});

const fila = (over: Record<string, unknown> = {}) => ({
  title: "Pasta al pesto",
  description: "Rica",
  steps: ["Cocinar", "Servir"],
  prepTimeMinutes: 10,
  cookTimeMinutes: 15,
  servings: 2,
  tags: ["italiana"],
  caloriesPerServing: 500,
  proteinG: 20,
  carbsG: 60,
  fatG: 18,
  nutriBadges: ["alto en proteína"],
  nutriAnalyzedAt: new Date(),
  ingredients: [
    { quantity: 200, unit: "g", quantityText: null, note: "seca", ingredient: { name: "pasta" } },
  ],
  ...over,
});

describe("toPublicRecipe — what it does publish", () => {
  it("includes the recipe content", () => {
    const pub = toPublicRecipe(fila() as never);
    expect(pub.title).toBe("Pasta al pesto");
    expect(pub.steps).toEqual(["Cocinar", "Servir"]);
    expect(pub.ingredients[0]).toEqual({
      name: "pasta", quantity: 200, unit: "g", quantityText: null, note: "seca",
    });
  });

  it("includes nutrition once it has been analysed", () => {
    expect(toPublicRecipe(fila() as never).caloriesPerServing).toBe(500);
  });

  it("omits nutrition when not analysed, instead of publishing misleading zeros", () => {
    const pub = toPublicRecipe(fila({ nutriAnalyzedAt: null }) as never);
    expect(pub.caloriesPerServing).toBeNull();
    expect(pub.proteinG).toBeNull();
    expect(pub.nutriBadges).toEqual([]);
  });
});

describe("toPublicRecipe — what it must NEVER leak", () => {
  // This is the test that matters: if someone adds a column to Recipe and
  // carelessly returns the whole object, this catches it.
  const PROHIBIDOS = [
    "id", "cookedCount", "lastCookedAt", "collections", "source",
    "createdAt", "updatedAt", "shareToken", "sharedAt", "nutriAnalyzedAt",
  ];

  it("does not expose personal or internal data", () => {
    const conTodo = fila({
      id: "cmr123",
      cookedCount: 12,
      lastCookedAt: new Date(),
      collections: [{ collection: { id: "c1", name: "Dieta" } }],
      source: "ai",
      createdAt: new Date(),
      updatedAt: new Date(),
      shareToken: "secreto",
      sharedAt: new Date(),
    });

    const pub = toPublicRecipe(conTodo as never);
    const claves = Object.keys(pub);

    for (const prohibido of PROHIBIDOS) {
      expect(claves, `no debe exponer ${prohibido}`).not.toContain(prohibido);
    }
  });

  it("the serialised JSON contains neither the token nor the cooked count", () => {
    const json = JSON.stringify(toPublicRecipe(fila({
      shareToken: "token-secreto-123", cookedCount: 12,
    }) as never));
    expect(json).not.toContain("token-secreto-123");
    expect(json).not.toContain("cookedCount");
  });

  it("does not leak the collection names", () => {
    const json = JSON.stringify(toPublicRecipe(fila({
      collections: [{ collection: { id: "c1", name: "Para la dieta" } }],
    }) as never));
    expect(json).not.toContain("Para la dieta");
  });
});
