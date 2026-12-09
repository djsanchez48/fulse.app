/**
 * Comportamiento: generar una receta nueva.
 *
 * La queja que lo origino: "esas recetas me parece que a ratos son medio
 * flojas". Mirando las 8 recetas guardadas, el problema no era como estaban
 * escritas (ya traian temperaturas y senales de punto) sino que eran todas la
 * misma: 3 de 6 con la forma proteina + arroz + vegetal.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";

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

const recetaValida = {
  title: "Lomo de cerdo con manzana",
  description: "El contraste que rompe la carne",
  prepTimeMinutes: 10, cookTimeMinutes: 25, servings: 2,
  tags: ["cerdo"],
  ingredients: [{ name: "lomo de cerdo", quantity: 500, unit: "g", quantityText: null, note: null }],
  steps: ["Seca el lomo", "Dóralo en la sartén"],
};

const perfil = {
  allergies: ["maní"], restrictions: [], dislikedIngredients: [],
  lovedIngredients: [], equipment: ["airfryer"], defaultServings: 2,
  goals: ["ganar_musculo", "mas_proteina"],
  memoryEnabled: false, memoryProfile: null,
  knowledgeProfile: "Entreno CrossFit por la mañana.",
};

async function promptDeSistema(): Promise<string> {
  await generateRecipe([{ role: "user", content: "algo para la cena" }]);
  return mockCreate.mock.calls[0][0].messages[0].content as string;
}

beforeEach(() => {
  vi.clearAllMocks();
  mockFindUnique.mockResolvedValue(perfil);
  mockCreate.mockResolvedValue({
    choices: [{ message: { content: JSON.stringify(recetaValida) } }],
    usage: { prompt_tokens: 100, completion_tokens: 200 },
  });
  mockLog.mockResolvedValue({});
  mockDraftCount.mockResolvedValue(0);
  mockDraftCreate.mockResolvedValue({ id: "draft-nuevo" });
  mockDraftFindMany.mockResolvedValue([]);
  mockDraftDeleteMany.mockResolvedValue({});
});

describe("Dado que pido una receta nueva", () => {
  it("cuando la IA genera, entonces NO se le pide la nutrición en la misma llamada", async () => {
    // Se calcula a demanda con el botón de la receta guardada. Antes venía aquí
    // y se tiraba a la basura: page.tsx nunca la enviaba al guardar.
    const system = await promptDeSistema();

    expect(system).not.toContain("nutriBadges");
    expect(system).not.toContain("caloriesPerServing");
  });

  it("cuando la IA genera, entonces no se le pide ser ordinaria", async () => {
    const system = await promptDeSistema();

    expect(system).not.toContain("ingredientes comunes");
    expect(system).toContain("supermercado normal");
  });

  it("cuando la IA genera, entonces se le pide una idea que levante el plato", async () => {
    const system = await promptDeSistema();

    expect(system).toContain("versión obvia del mismo plato");
  });

  it("cuando la IA genera, entonces mi objetivo entra como contexto", async () => {
    const system = await promptDeSistema();

    expect(system).toContain("ganar_musculo");
  });

  it("cuando la IA genera, entonces se le prohíbe volver mi objetivo un paso de cocina", async () => {
    // Dos recetas tenían "acompaña con arroz para completar los carbohidratos"
    // COMO paso de la receta. Eso no es cocinar.
    const system = await promptDeSistema();

    expect(system).toContain("NUNCA lo conviertas en un paso de cocina");
  });

  it("cuando la IA genera, entonces generar sigue siendo creativo", async () => {
    await generateRecipe([{ role: "user", content: "algo para la cena" }]);

    // A diferencia de editar (0.2), generar se queda arriba, pero declarado.
    expect(mockCreate.mock.calls[0][0].temperature).toBe(1.0);
  });

  it("cuando la receta sale bien, entonces queda un borrador para recuperarla", async () => {
    const r = await generateRecipe([{ role: "user", content: "algo para la cena" }]);

    expect(r.draftId).toBe("draft-nuevo");
  });
});

describe("Dado que tengo alergias declaradas", () => {
  it("cuando se genera cualquier receta, entonces la alergia viaja como prohibición", async () => {
    const system = await promptDeSistema();

    expect(system).toContain("maní");
    expect(system).toContain("NUNCA incluir");
  });
});

describe("Dado que la app aprendió qué ingredientes uso", () => {
  it("cuando son genéricos como la sal y el ajo, entonces no se los presenta como mi firma", () => {
    const bloque = buildMemoryBlock({
      ingredients: {
        sal: { score: 9, count: 9 },
        ajo: { score: 8, count: 8 },
        "aceite de oliva": { score: 7, count: 7 },
      },
    });

    expect(bloque).toBe("");
  });

  it("cuando un ingrediente aparece en pocas recetas, entonces todavía no cuenta", () => {
    const bloque = buildMemoryBlock({
      ingredients: { zapallo: { score: 2, count: 2 } },
    });

    expect(bloque).toBe("");
  });

  it("cuando un ingrediente de verdad se repite, entonces sí se le cuenta a la IA", () => {
    const bloque = buildMemoryBlock({
      ingredients: { zapallo: { score: 5, count: 5 } },
    });

    expect(bloque).toContain("zapallo");
  });
});

describe("Dado un perfil recién creado, sin nada configurado", () => {
  it("cuando se genera, entonces el prompt no se rompe ni inventa restricciones", () => {
    const system = buildSystemPrompt({
      allergies: [], restrictions: [], dislikedIngredients: [],
      lovedIngredients: [], equipment: [], defaultServings: 2,
    });

    expect(system).toContain("ninguna");
    expect(system).toContain("utensilios básicos");
  });
});
