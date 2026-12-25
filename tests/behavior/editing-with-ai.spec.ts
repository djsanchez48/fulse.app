/**
 * Behaviour: editing an already-saved recipe with AI.
 *
 * The complaint behind it: "I feel like it often redoes it, it doesn't keep much
 * of the original". Measured, the cause was variance (temperature defaulting to
 * 1.0) plus a generator prompt reused as an editor.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";

const { mockCreate, mockFindUnique, mockLog } = vi.hoisted(() => ({
  mockCreate: vi.fn(),
  mockFindUnique: vi.fn(),
  mockLog: vi.fn(),
}));

vi.mock("openai", () => {
  function MockOpenAI() {
    // @ts-expect-error mock
    this.chat = { completions: { create: mockCreate } };
  }
  return { default: MockOpenAI, __esModule: true };
});

vi.mock("@/lib/prisma", () => ({
  prisma: {
    userProfile: { findUnique: mockFindUnique },
    aiGeneration: { create: mockLog },
  },
}));

const { adjustRecipe, buildAdjustPrompt } = await import("@/lib/ai/recipe-adjuster");

const recipe = {
  title: "Tzatziki",
  description: "Salsa griega de yogur",
  steps: ["Ralla el pepino", "Escúrrelo bien", "Mezcla con el yogur"],
  prepTimeMinutes: 10,
  cookTimeMinutes: 0,
  servings: 4,
  tags: ["griego", "salsa"],
  ingredients: [
    { name: "yogur griego", quantity: 400, unit: "g", quantityText: null, note: null },
    { name: "pepino", quantity: 1, unit: null, quantityText: null, note: null },
  ],
};

const validResponse = {
  title: "Tzatziki",
  description: "Salsa griega de yogur",
  prepTimeMinutes: 10,
  cookTimeMinutes: 0,
  servings: 8,
  tags: ["griego", "salsa"],
  ingredients: [
    { name: "yogur griego", quantity: 800, unit: "g", quantityText: null, note: null },
    { name: "pepino", quantity: 2, unit: null, quantityText: null, note: null },
  ],
  steps: ["Ralla el pepino", "Escúrrelo bien", "Mezcla con el yogur"],
};

beforeEach(() => {
  vi.clearAllMocks();
  mockFindUnique.mockResolvedValue({
    allergies: ["maní"], restrictions: [], dislikedIngredients: [],
    lovedIngredients: [], equipment: ["airfryer"], defaultServings: 2,
    goals: ["ganar_musculo"], memoryEnabled: false, memoryProfile: null,
    knowledgeProfile: "Entreno CrossFit por la mañana. Busco más proteína.",
  });
  mockCreate.mockResolvedValue({
    choices: [{ message: { content: JSON.stringify(validResponse) } }],
    usage: { prompt_tokens: 100, completion_tokens: 200 },
  });
  mockLog.mockResolvedValue({});
});

describe("Given I ask for an adjustment on a recipe I already tuned", () => {
  it("when the AI edits, then it works in deterministic mode, not creative", async () => {
    await adjustRecipe("u_test", recipe, "dobla las porciones");

    // Editing must give the same result every time. DeepSeek defaults to 1.0,
    // and with that it rewrote between 1 and 5 of 5 steps depending on the run.
    expect(mockCreate.mock.calls[0][0].temperature).toBe(0.2);
  });

  it("when the AI edits, then it does NOT get the recipe-generation prompt", async () => {
    await adjustRecipe("u_test", recipe, "dobla las porciones");

    const system = mockCreate.mock.calls[0][0].messages[0].content as string;
    expect(system).toContain("editor de recetas");
    expect(system).not.toContain("Genera UNA receta");
  });

  it("when the AI edits, then it is not asked for nutrition or preference detection", async () => {
    await adjustRecipe("u_test", recipe, "dobla las porciones");

    const system = mockCreate.mock.calls[0][0].messages[0].content as string;
    expect(system).not.toContain("nutriBadges");
    expect(system).not.toContain("profileHints");
  });

  it("when the AI edits, then my allergies and my equipment are still law", async () => {
    await adjustRecipe("u_test", recipe, "dobla las porciones");

    const system = mockCreate.mock.calls[0][0].messages[0].content as string;
    expect(system).toContain("maní");
    expect(system).toContain("airfryer");
  });

  it("when the AI edits, then it gets the steps numbered as an anchor", async () => {
    const prompt = buildAdjustPrompt(recipe, "dobla las porciones");

    expect(prompt).toContain("1. Ralla el pepino");
    expect(prompt).toContain("3. Mezcla con el yogur");
  });

  it("when the AI edits, then it is forbidden to touch what I did not ask about", async () => {
    const prompt = buildAdjustPrompt(recipe, "dobla las porciones");

    expect(prompt).toContain("El título");
    expect(prompt).toContain("CARÁCTER POR CARÁCTER");
  });

  it("when the AI returns something broken, then it is discarded with a clear error", async () => {
    mockCreate.mockResolvedValue({
      choices: [{ message: { content: '{"title": "sin pasos ni ingredientes"}' } }],
      usage: {},
    });

    await expect(adjustRecipe("u_test", recipe, "dobla las porciones")).rejects.toThrow(/api_error.ai_invalid_format/);
  });

  it("when the adjustment works, then what it cost is recorded", async () => {
    await adjustRecipe("u_test", recipe, "dobla las porciones");

    expect(mockLog).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ promptTokens: 100, completionTokens: 200 }),
      }),
    );
  });
});
