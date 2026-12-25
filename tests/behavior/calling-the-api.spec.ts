import { describe, it, expect, vi, beforeEach } from "vitest";
import { translations } from "../../src/lib/i18n";

// The 20 API routes had no tests of their own. They are about to grow a user
// filter in 67 queries, and doing that without a net is walking in the dark.
// See docs/HU-deuda-i18n-codigo-muerto-y-tests.md.
//
// Prisma is faked: the only database this project has is production, and
// nothing here is allowed to touch it.

const db = vi.hoisted(() => {
  const model = () => ({
    findMany: vi.fn(), findUnique: vi.fn(), findFirst: vi.fn(), create: vi.fn(),
    update: vi.fn(), upsert: vi.fn(), delete: vi.fn(), deleteMany: vi.fn(), count: vi.fn(),
  });
  return {
    recipe: model(), collection: model(), generationDraft: model(), userProfile: model(),
    ingredient: model(), recipeIngredient: model(), recipeCollection: model(),
    preferenceEvent: model(), aiGeneration: model(),
    $transaction: vi.fn(),
  };
});

const ai = vi.hoisted(() => ({
  generateRecipe: vi.fn(), parseRecipe: vi.fn(),
  detectIngredientsFromImage: vi.fn(), adjustRecipe: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({ prisma: db }));
vi.mock("@/lib/ai/recipe-generator", () => ({ generateRecipe: ai.generateRecipe }));
vi.mock("@/lib/ai/recipe-parser", () => ({ parseRecipe: ai.parseRecipe }));
vi.mock("@/lib/ai/vision", () => ({ detectIngredientsFromImage: ai.detectIngredientsFromImage }));
vi.mock("@/lib/ai/recipe-adjuster", () => ({ adjustRecipe: ai.adjustRecipe }));
vi.mock("@/lib/insights/track", () => ({
  trackEvents: vi.fn().mockResolvedValue(undefined),
  extractEventPayloads: vi.fn().mockReturnValue([]),
}));

const post = (body: unknown, url = "http://localhost/api") =>
  new Request(url, { method: "POST", body: JSON.stringify(body), headers: { "content-type": "application/json" } }) as never;
const put = (body: unknown, url = "http://localhost/api") =>
  new Request(url, { method: "PUT", body: JSON.stringify(body), headers: { "content-type": "application/json" } }) as never;
const patch = (body: unknown, url = "http://localhost/api") =>
  new Request(url, { method: "PATCH", body: JSON.stringify(body), headers: { "content-type": "application/json" } }) as never;
const get = (url = "http://localhost/api") => new Request(url) as never;
const ctx = (id: string) => ({ params: Promise.resolve({ id }) });

/** Every answer this project refuses with has to be a key, never a sentence. */
async function errorKeyOf(res: Response): Promise<string> {
  const body = await res.json();
  expect(typeof body.error).toBe("string");
  expect(body.error).toMatch(/^api_error\.[a-z_]+$/);
  expect(Object.keys(translations.es)).toContain(body.error);
  return body.error;
}

beforeEach(() => {
  vi.clearAllMocks();
  db.$transaction.mockImplementation(async (arg: unknown) =>
    typeof arg === "function" ? (arg as (c: unknown) => unknown)(db) : arg,
  );
});

describe("Given I open a screen that lists what I have", () => {
  it("when the list is empty, then it answers with an empty list and not an error", async () => {
    const { GET } = await import("@/app/api/drafts/route");
    db.generationDraft.findMany.mockResolvedValue([]);
    const res = await GET();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual([]);
  });

  it("when I ask for my drafts, then only the ten most recent are sent", async () => {
    const { GET } = await import("@/app/api/drafts/route");
    db.generationDraft.findMany.mockResolvedValue([]);
    await GET();
    expect(db.generationDraft.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ take: 10, orderBy: { createdAt: "desc" } }),
    );
  });

  it("when the database is down, then it answers with a key and a 500", async () => {
    const { GET } = await import("@/app/api/drafts/route");
    db.generationDraft.findMany.mockRejectedValue(new Error("connection refused"));
    const res = await GET();
    expect(res.status).toBe(500);
    expect(await errorKeyOf(res)).toBe("api_error.drafts_fetch_failed");
  });

  it("when the database is down listing collections, then it answers with a key", async () => {
    const { GET } = await import("@/app/api/collections/route");
    db.collection.findMany.mockRejectedValue(new Error("boom"));
    const res = await GET();
    expect(res.status).toBe(500);
    expect(await errorKeyOf(res)).toBe("api_error.collections_fetch_failed");
  });

  it("when the database is down listing ingredients, then it answers with a key", async () => {
    const { GET } = await import("@/app/api/ingredients/route");
    db.ingredient.findMany.mockRejectedValue(new Error("boom"));
    const res = await GET();
    expect(res.status).toBe(500);
    expect(await errorKeyOf(res)).toBe("api_error.ingredients_fetch_failed");
  });
});

describe("Given I send something incomplete", () => {
  it("when I create a list with no name, then it refuses with 400", async () => {
    const { POST } = await import("@/app/api/collections/route");
    const res = await POST(post({ emoji: "⭐" }));
    expect(res.status).toBe(400);
    expect(await errorKeyOf(res)).toBe("api_error.name_required");
    expect(db.collection.create).not.toHaveBeenCalled();
  });

  it("when I ask for a recipe with no messages, then it refuses with 400", async () => {
    const { POST } = await import("@/app/api/ai/generate/route");
    const res = await POST(post({}));
    expect(res.status).toBe(400);
    expect(await errorKeyOf(res)).toBe("api_error.messages_required");
    expect(ai.generateRecipe).not.toHaveBeenCalled();
  });

  it("when I scan with no image, then it refuses and never calls the model", async () => {
    const { POST } = await import("@/app/api/ai/vision/route");
    const res = await POST(post({}));
    expect(res.status).toBe(400);
    expect(await errorKeyOf(res)).toBe("api_error.image_required");
    expect(ai.detectIngredientsFromImage).not.toHaveBeenCalled();
  });

  it("when I paste an empty recipe, then it refuses with 400", async () => {
    const { POST } = await import("@/app/api/ai/parse-recipe/route");
    const res = await POST(post({ text: "" }));
    expect(res.status).toBe(400);
    expect(await errorKeyOf(res)).toBe("api_error.recipe_text_required");
    expect(ai.parseRecipe).not.toHaveBeenCalled();
  });

  it("when I paste something enormous, then it refuses instead of paying for it", async () => {
    const { POST } = await import("@/app/api/ai/parse-recipe/route");
    const res = await POST(post({ text: "a".repeat(100_000) }));
    expect(res.status).toBe(400);
    expect(await errorKeyOf(res)).toBe("api_error.text_too_long");
    expect(ai.parseRecipe).not.toHaveBeenCalled();
  });

  it("when I save my notes empty, then it refuses with 400", async () => {
    const { PUT } = await import("@/app/api/profile/knowledge/route");
    const res = await PUT(put({}));
    expect(res.status).toBe(400);
    expect(await errorKeyOf(res)).toBe("api_error.text_required");
  });
});

describe("Given I name a list that already exists", () => {
  it("when I create it, then it refuses with 409 and does not create a second one", async () => {
    const { POST } = await import("@/app/api/collections/route");
    db.collection.findUnique.mockResolvedValue({ id: "c1", name: "Pollo" });
    const res = await POST(post({ name: "Pollo" }));
    expect(res.status).toBe(409);
    expect(await errorKeyOf(res)).toBe("api_error.collection_name_taken");
    expect(db.collection.create).not.toHaveBeenCalled();
  });

  it("when the name is free, then it creates it and answers 201", async () => {
    const { POST } = await import("@/app/api/collections/route");
    db.collection.findUnique.mockResolvedValue(null);
    db.collection.create.mockResolvedValue({ id: "c2", name: "Pasta", emoji: null, _count: { recipes: 0 } });
    const res = await POST(post({ name: "Pasta" }));
    expect(res.status).toBe(201);
    expect(await res.json()).toMatchObject({ name: "Pasta" });
  });
});

describe("Given I ask for something that is not there", () => {
  it("when I open a recipe that does not exist, then it answers 404 with a key", async () => {
    const { GET } = await import("@/app/api/recipes/[id]/route");
    db.recipe.findUnique.mockResolvedValue(null);
    const res = await GET(get(), ctx("nope"));
    expect(res.status).toBe(404);
    expect(await errorKeyOf(res)).toBe("api_error.recipe_not_found");
  });

  it("when I mark a recipe that does not exist as cooked, then it answers 404", async () => {
    const { POST } = await import("@/app/api/recipes/[id]/cook/route");
    db.recipe.findUnique.mockResolvedValue(null);
    const res = await POST(post({}), ctx("nope"));
    expect(res.status).toBe(404);
    expect(await errorKeyOf(res)).toBe("api_error.recipe_not_found");
  });

  it("when I share a recipe that does not exist, then it answers 404 and mints no link", async () => {
    const { POST } = await import("@/app/api/recipes/[id]/share/route");
    db.recipe.findUnique.mockResolvedValue(null);
    const res = await POST(post({}), ctx("nope"));
    expect(res.status).toBe(404);
    expect(await errorKeyOf(res)).toBe("api_error.recipe_not_found");
    expect(db.recipe.update).not.toHaveBeenCalled();
  });

  it("when I rename a list that does not exist, then it answers 404", async () => {
    const { PATCH } = await import("@/app/api/collections/[id]/route");
    db.collection.findUnique.mockResolvedValue(null);
    const res = await PATCH(patch({ name: "Otra" }), ctx("nope"));
    expect(res.status).toBe(404);
    expect(await errorKeyOf(res)).toBe("api_error.collection_not_found");
  });
});

describe("Given health data, which I have to agree to before it is stored", () => {
  it("when I send my weight without ever consenting, then it refuses with 403", async () => {
    const { PUT } = await import("@/app/api/profile/route");
    db.userProfile.findUnique.mockResolvedValue({ id: "main", healthDataConsentAt: null });
    const res = await PUT(put({ weightKg: 70 }));
    expect(res.status).toBe(403);
    expect(await errorKeyOf(res)).toBe("api_error.consent_required");
    expect(db.userProfile.upsert).not.toHaveBeenCalled();
  });

  it("when I consent in the same request, then it is stored", async () => {
    const { PUT } = await import("@/app/api/profile/route");
    db.userProfile.findUnique.mockResolvedValue({ id: "main", healthDataConsentAt: null });
    db.userProfile.upsert.mockResolvedValue({ id: "main" });
    const res = await PUT(put({ weightKg: 70, healthDataConsent: true }));
    expect(res.status).toBe(200);
    expect(db.userProfile.upsert).toHaveBeenCalled();
  });

  it("when I change something that is not health data, then no consent is demanded", async () => {
    const { PUT } = await import("@/app/api/profile/route");
    db.userProfile.findUnique.mockResolvedValue({ id: "main", healthDataConsentAt: null });
    db.userProfile.upsert.mockResolvedValue({ id: "main" });
    const res = await PUT(put({ defaultServings: 4 }));
    expect(res.status).toBe(200);
  });
});

describe("Given anything at all goes wrong", () => {
  it("when a route refuses, then it never answers with a sentence a person wrote", async () => {
    // Every refusal above already went through errorKeyOf, which checks the
    // shape AND that the key exists in i18n. This one proves the check bites.
    await expect(
      errorKeyOf(new Response(JSON.stringify({ error: "No autorizado" })) as Response),
    ).rejects.toThrow();
  });
});
