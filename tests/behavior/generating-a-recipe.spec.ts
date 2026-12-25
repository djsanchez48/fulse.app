/**
 * Behaviour: generating a new recipe.
 *
 * The complaint behind it: "those recipes feel kind of weak sometimes". Looking
 * at the 8 saved recipes, the problem was not how they were written (they
 * already had temperatures and doneness cues) but that they were all the same
 * one: 3 of 6 with the protein + rice + vegetable shape.
 *
 * The prompt assertions below quote Spanish text on purpose: the prompt is in
 * Spanish because it asks the model for Spanish recipes.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { readFileSync } from "node:fs";

const {
  mockCreate, mockFindUnique, mockLog,
  mockDraftCount, mockDraftCreate, mockDraftFindMany, mockDraftDeleteMany,
} = vi.hoisted(() => ({
  mockCreate: vi.fn(),
  mockFindUnique: vi.fn(),
  mockLog: vi.fn(),
  mockDraftCount: vi.fn(),
  mockDraftCreate: vi.fn(),
  mockDraftFindMany: vi.fn(),
  mockDraftDeleteMany: vi.fn(),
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
    generationDraft: {
      count: mockDraftCount, create: mockDraftCreate,
      findMany: mockDraftFindMany, deleteMany: mockDraftDeleteMany,
    },
  },
}));

const { generateRecipe, buildSystemPrompt, buildMemoryBlock } =
  await import("@/lib/ai/recipe-generator");

const validRecipe = {
  title: "Lomo de cerdo con manzana",
  description: "El contraste que rompe la carne",
  prepTimeMinutes: 10, cookTimeMinutes: 25, servings: 2,
  tags: ["cerdo"],
  ingredients: [{ name: "lomo de cerdo", quantity: 500, unit: "g", quantityText: null, note: null }],
  steps: ["Seca el lomo", "Dóralo en la sartén"],
};

const profile = {
  allergies: ["maní"], restrictions: [], dislikedIngredients: [],
  lovedIngredients: [], equipment: ["airfryer"], defaultServings: 2,
  goals: ["ganar_musculo", "mas_proteina"],
  memoryEnabled: false, memoryProfile: null,
  knowledgeProfile: "Entreno CrossFit por la mañana.",
};

async function systemPrompt(): Promise<string> {
  await generateRecipe("u_test", [{ role: "user", content: "algo para la cena" }]);
  return mockCreate.mock.calls[0][0].messages[0].content as string;
}

beforeEach(() => {
  vi.clearAllMocks();
  mockFindUnique.mockResolvedValue(profile);
  mockCreate.mockResolvedValue({
    choices: [{ message: { content: JSON.stringify(validRecipe) } }],
    usage: { prompt_tokens: 100, completion_tokens: 200 },
  });
  mockLog.mockResolvedValue({});
  mockDraftCount.mockResolvedValue(0);
  mockDraftCreate.mockResolvedValue({ id: "draft-nuevo" });
  mockDraftFindMany.mockResolvedValue([]);
  mockDraftDeleteMany.mockResolvedValue({});
});

describe("Given I ask for a new recipe", () => {
  it("when the AI generates, then it is NOT asked for nutrition in the same call", async () => {
    // It is computed on demand from the saved recipe's button. It used to come
    // from here and was thrown away: page.tsx never sent it when saving.
    const system = await systemPrompt();

    expect(system).not.toContain("nutriBadges");
    expect(system).not.toContain("caloriesPerServing");
  });

  it("when the AI generates, then it is not asked to be ordinary", async () => {
    const system = await systemPrompt();

    expect(system).not.toContain("ingredientes comunes");
    expect(system).toContain("supermercado normal");
  });

  it("when the AI generates, then it is asked for an idea that lifts the dish", async () => {
    const system = await systemPrompt();

    expect(system).toContain("versión obvia del mismo plato");
  });

  it("when the AI generates, then my goal comes in as context", async () => {
    const system = await systemPrompt();

    expect(system).toContain("ganar_musculo");
  });

  it("when the AI generates, then it is forbidden to turn my goal into a cooking step", async () => {
    // Two recipes had "serve with rice to complete the carbs" AS a recipe step.
    // That is not cooking.
    const system = await systemPrompt();

    expect(system).toContain("NUNCA lo conviertas en un paso de cocina");
  });

  it("when the AI generates, then generating stays creative", async () => {
    await generateRecipe("u_test", [{ role: "user", content: "algo para la cena" }]);

    // Unlike editing (0.2), generating stays high — but declared.
    expect(mockCreate.mock.calls[0][0].temperature).toBe(1.0);
  });

  it("when the recipe comes out fine, then a draft is left to recover it", async () => {
    const result = await generateRecipe("u_test", [{ role: "user", content: "algo para la cena" }]);

    expect(result.draftId).toBe("draft-nuevo");
  });
});

describe("Given I have declared allergies", () => {
  it("when any recipe is generated, then the allergy travels as a prohibition", async () => {
    const system = await systemPrompt();

    expect(system).toContain("maní");
    expect(system).toContain("NUNCA incluir");
  });
});

describe("Given the app learned which ingredients I use", () => {
  it("when they are generic like salt and garlic, then they are not sold as my signature", () => {
    const block = buildMemoryBlock({
      ingredients: {
        sal: { score: 9, count: 9 },
        ajo: { score: 8, count: 8 },
        "aceite de oliva": { score: 7, count: 7 },
      },
    });

    expect(block).toBe("");
  });

  it("when an ingredient shows up in few recipes, then it does not count yet", () => {
    const block = buildMemoryBlock({
      ingredients: { zapallo: { score: 2, count: 2 } },
    });

    expect(block).toBe("");
  });

  it("when an ingredient genuinely repeats, then the AI is told about it", () => {
    const block = buildMemoryBlock({
      ingredients: { zapallo: { score: 5, count: 5 } },
    });

    expect(block).toContain("zapallo");
  });
});

describe("Given a brand-new profile with nothing configured", () => {
  it("when generating, then the prompt neither breaks nor invents restrictions", () => {
    const prompt = buildSystemPrompt({
      allergies: [], restrictions: [], dislikedIngredients: [],
      lovedIngredients: [], equipment: [], defaultServings: 2,
    });

    expect(prompt).toContain("ninguna");
    expect(prompt).toContain("utensilios básicos");
  });
});

describe("Given the user opens Crear with unsaved recipes waiting", () => {
  const page = () => readFileSync("src/app/page.tsx", "utf8");

  it("when the drafts have not arrived yet, then the strip shows a placeholder instead of nothing", () => {
    // It used to render only when drafts.length > 0, so for the ~0.5-1s the
    // request takes the screen showed nothing and then popped the list in.
    expect(page()).toContain("{draftsLoading && (");
  });

  it("when the request fails, then the placeholder stops instead of pulsing forever", () => {
    // Same trap that left "Mis recetas" stuck: a flag the effect turns off only
    // on the happy path. It is turned off in a finally.
    const src = page();
    const off = src.indexOf("setDraftsLoading(false)");
    expect(off).toBeGreaterThan(-1);
    // It must sit in a finally, not on the happy path after the fetch.
    expect(src.slice(Math.max(0, off - 120), off)).toContain("} finally {");
  });
});
