/**
 * Comportamiento: editar con IA una receta ya guardada.
 *
 * La queja que lo origino: "siento que muchas veces la rehace, no mantiene
 * muchas cosas". Medido, la causa era varianza (temperature 1.0 por defecto) mas
 * un prompt de generador reusado como editor.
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

const receta = {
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

const respuestaValida = {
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
    choices: [{ message: { content: JSON.stringify(respuestaValida) } }],
    usage: { prompt_tokens: 100, completion_tokens: 200 },
  });
  mockLog.mockResolvedValue({});
});

describe("Dado que pido un ajuste sobre una receta que ya tengo afinada", () => {
  it("cuando la IA edita, entonces trabaja en modo determinista y no creativo", async () => {
    await adjustRecipe(receta, "dobla las porciones");

    // Editar debe dar el mismo resultado cada vez. El default de DeepSeek es 1.0
    // y con eso reescribia entre 1 y 5 de 5 pasos segun la corrida.
    expect(mockCreate.mock.calls[0][0].temperature).toBe(0.2);
  });

  it("cuando la IA edita, entonces NO recibe el prompt de generar recetas", async () => {
    await adjustRecipe(receta, "dobla las porciones");

    const system = mockCreate.mock.calls[0][0].messages[0].content as string;
    expect(system).toContain("editor de recetas");
    expect(system).not.toContain("Genera UNA receta");
  });

  it("cuando la IA edita, entonces no se le pide nutrición ni detectar preferencias", async () => {
    await adjustRecipe(receta, "dobla las porciones");

    const system = mockCreate.mock.calls[0][0].messages[0].content as string;
    expect(system).not.toContain("nutriBadges");
    expect(system).not.toContain("profileHints");
  });

  it("cuando la IA edita, entonces mis alergias y mi equipo siguen siendo ley", async () => {
    await adjustRecipe(receta, "dobla las porciones");

    const system = mockCreate.mock.calls[0][0].messages[0].content as string;
    expect(system).toContain("maní");
    expect(system).toContain("airfryer");
  });

  it("cuando la IA edita, entonces se le dan los pasos numerados como ancla", async () => {
    const prompt = buildAdjustPrompt(receta, "dobla las porciones");

    expect(prompt).toContain("1. Ralla el pepino");
    expect(prompt).toContain("3. Mezcla con el yogur");
  });

  it("cuando la IA edita, entonces se le prohíbe tocar lo que no pedí", async () => {
    const prompt = buildAdjustPrompt(receta, "dobla las porciones");

    expect(prompt).toContain("El título");
    expect(prompt).toContain("CARÁCTER POR CARÁCTER");
  });

  it("cuando la IA devuelve algo roto, entonces se descarta con un error claro", async () => {
    mockCreate.mockResolvedValue({
      choices: [{ message: { content: '{"title": "sin pasos ni ingredientes"}' } }],
      usage: {},
    });

    await expect(adjustRecipe(receta, "dobla las porciones")).rejects.toThrow(/formato inválido/);
  });

  it("cuando el ajuste funciona, entonces queda registrado lo que costó", async () => {
    await adjustRecipe(receta, "dobla las porciones");

    expect(mockLog).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ promptTokens: 100, completionTokens: 200 }),
      }),
    );
  });
});
