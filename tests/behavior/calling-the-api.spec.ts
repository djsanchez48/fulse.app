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
    createMany: vi.fn(), groupBy: vi.fn(),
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

// Who is asking. Mocked rather than faked through NextAuth so the routes can
// be driven as two different people — which is the whole point now that the
// data is split by owner.
const ME = "u_david";
const SOMEONE_ELSE = "u_otra_persona";

const auth = vi.hoisted(() => ({ currentUser: vi.fn() }));

vi.mock("@/lib/auth/current-user", () => ({
  currentUser: auth.currentUser,
  unauthorized: () =>
    new Response(JSON.stringify({ error: "api_error.unauthorized" }), {
      status: 401,
      headers: { "content-type": "application/json" },
    }),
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
  auth.currentUser.mockResolvedValue({ id: ME, email: "david@example.com" });
  // A fresh month by default. Left unset it returns undefined, and
  // `undefined >= limit` is false, so every test would pass the cap by
  // accident instead of because the cap let it through.
  db.aiGeneration.count.mockResolvedValue(0);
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

// ---------------------------------------------------------------------------
// The data is split by owner now. These are the cases that matter: the ones
// where somebody holds an id that is not theirs.
// See docs/HU-separar-datos-por-usuario.md.
// ---------------------------------------------------------------------------

/** A record that exists, and belongs to somebody who is not me. */
const theirs = (extra: Record<string, unknown> = {}) => ({
  id: "r1", title: "Su receta", userId: SOMEONE_ELSE, ...extra,
});
/** The same record, mine. */
const mine = (extra: Record<string, unknown> = {}) => ({
  id: "r1", title: "Mi receta", userId: ME, ingredients: [], collections: [], ...extra,
});

describe("Given a recipe that belongs to somebody else", () => {
  it("when I open it by id, then it answers as if it did not exist", async () => {
    const { GET } = await import("@/app/api/recipes/[id]/route");
    db.recipe.findUnique.mockResolvedValue(theirs());
    const res = await GET(get(), ctx("r1"));
    expect(res.status).toBe(404);
    expect(await errorKeyOf(res)).toBe("api_error.recipe_not_found");
  });

  it("when I edit it, then nothing is written", async () => {
    const { PATCH } = await import("@/app/api/recipes/[id]/route");
    db.recipe.findUnique.mockResolvedValue(theirs());
    const res = await PATCH(patch({ title: "Secuestrada" }), ctx("r1"));
    expect(res.status).toBe(404);
    expect(db.recipe.update).not.toHaveBeenCalled();
  });

  it("when I delete it, then nothing is deleted", async () => {
    const { DELETE } = await import("@/app/api/recipes/[id]/route");
    db.recipe.findUnique.mockResolvedValue(theirs());
    const res = await DELETE(get(), ctx("r1"));
    expect(res.status).toBe(404);
    expect(db.recipe.delete).not.toHaveBeenCalled();
  });

  it("when I mark it as cooked, then the count is not touched", async () => {
    const { POST } = await import("@/app/api/recipes/[id]/cook/route");
    db.recipe.findUnique.mockResolvedValue(theirs({ cookedCount: 3 }));
    const res = await POST(post({}), ctx("r1"));
    expect(res.status).toBe(404);
    expect(db.recipe.update).not.toHaveBeenCalled();
  });

  it("when I create a public link for it, then no token is minted", async () => {
    const { POST } = await import("@/app/api/recipes/[id]/share/route");
    db.recipe.findUnique.mockResolvedValue(theirs({ shareToken: null }));
    const res = await POST(post({}), ctx("r1"));
    expect(res.status).toBe(404);
    expect(db.recipe.update).not.toHaveBeenCalled();
  });

  it("when I ask the AI to adjust it, then the model is never called", async () => {
    const { POST } = await import("@/app/api/recipes/[id]/adjust/route");
    db.recipe.findUnique.mockResolvedValue(theirs({ ingredients: [] }));
    const res = await POST(post({ instruction: "dobla las porciones" }), ctx("r1"));
    expect(res.status).toBe(404);
    expect(ai.adjustRecipe).not.toHaveBeenCalled();
  });
});

describe("Given a list or a draft that belongs to somebody else", () => {
  it("when I rename their list, then nothing is written", async () => {
    const { PATCH } = await import("@/app/api/collections/[id]/route");
    db.collection.findUnique.mockResolvedValue({ id: "c1", name: "Suya", userId: SOMEONE_ELSE });
    const res = await PATCH(patch({ name: "Mía" }), ctx("c1"));
    expect(res.status).toBe(404);
    expect(db.collection.update).not.toHaveBeenCalled();
  });

  it("when I delete their list, then nothing is deleted", async () => {
    const { DELETE } = await import("@/app/api/collections/[id]/route");
    db.collection.findUnique.mockResolvedValue({ id: "c1", name: "Suya", userId: SOMEONE_ELSE });
    const res = await DELETE(get(), ctx("c1"));
    expect(res.status).toBe(404);
    expect(db.collection.delete).not.toHaveBeenCalled();
  });

  it("when I discard their draft, then nothing is deleted", async () => {
    const { DELETE } = await import("@/app/api/drafts/[id]/route");
    db.generationDraft.findUnique.mockResolvedValue({ id: "d1", userId: SOMEONE_ELSE, recipeJson: {} });
    const res = await DELETE(get(), ctx("d1"));
    expect(res.status).toBe(404);
    expect(db.generationDraft.delete).not.toHaveBeenCalled();
  });

  it("when I file MY recipe into THEIR list, then the list is not used", async () => {
    const { PATCH } = await import("@/app/api/recipes/[id]/route");
    db.recipe.findUnique.mockResolvedValue(mine());
    // The id travels in the body, so the route has to check it rather than
    // trust it. The fake answers according to what is actually asked: filtered
    // by me it finds nothing, unfiltered it hands their list over. A fake that
    // returned [] either way would pass even with the check deleted.
    db.collection.findMany.mockImplementation(async (args: { where?: { userId?: string } }) =>
      args?.where?.userId === ME ? [] : [{ id: "c_de_otra_persona" }],
    );
    db.recipeCollection.findMany.mockResolvedValue([]);
    db.recipe.update.mockResolvedValue(mine());
    await PATCH(patch({ collectionIds: ["c_de_otra_persona"] }), ctx("r1"));
    expect(db.recipeCollection.createMany).not.toHaveBeenCalled();
  });
});

describe("Given my own screens", () => {
  it("when I open my own recipe, then I can still read it", async () => {
    const { GET } = await import("@/app/api/recipes/[id]/route");
    db.recipe.findUnique.mockResolvedValue(mine());
    const res = await GET(get(), ctx("r1"));
    expect(res.status).toBe(200);
  });

  it("when I list my recipes, then the query is filtered by me", async () => {
    const { GET } = await import("@/app/api/recipes/route");
    db.recipe.findMany.mockResolvedValue([]);
    await GET(get("http://localhost/api/recipes"));
    expect(db.recipe.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: expect.objectContaining({ userId: ME }) }),
    );
  });

  it("when I list my drafts, then the query is filtered by me", async () => {
    const { GET } = await import("@/app/api/drafts/route");
    db.generationDraft.findMany.mockResolvedValue([]);
    await GET();
    expect(db.generationDraft.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { userId: ME } }),
    );
  });

  it("when I list my collections, then the query is filtered by me", async () => {
    const { GET } = await import("@/app/api/collections/route");
    db.collection.findMany.mockResolvedValue([]);
    await GET();
    expect(db.collection.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { userId: ME } }),
    );
  });

  it("when I name a list the same as somebody else's, then it is allowed", async () => {
    const { POST } = await import("@/app/api/collections/route");
    // Looked up as (owner, name): their "Pollo" is invisible to this query.
    db.collection.findUnique.mockResolvedValue(null);
    db.collection.create.mockResolvedValue({ id: "c2", name: "Pollo", userId: ME });
    const res = await POST(post({ name: "Pollo" }));
    expect(res.status).toBe(201);
    expect(db.collection.findUnique).toHaveBeenCalledWith({
      where: { userId_name: { userId: ME, name: "Pollo" } },
    });
  });
});

describe("Given nobody is signed in", () => {
  it("when a request still reaches a route, then it is turned away with a key", async () => {
    auth.currentUser.mockResolvedValue(null);
    const { GET } = await import("@/app/api/recipes/route");
    const res = await GET(get("http://localhost/api/recipes"));
    expect(res.status).toBe(401);
    expect(await errorKeyOf(res)).toBe("api_error.unauthorized");
    expect(db.recipe.findMany).not.toHaveBeenCalled();
  });

  it("when a request still reaches the generator, then the model is never called", async () => {
    auth.currentUser.mockResolvedValue(null);
    const { POST } = await import("@/app/api/ai/generate/route");
    const res = await POST(post({ messages: [{ role: "user", content: "algo" }] }));
    expect(res.status).toBe(401);
    expect(ai.generateRecipe).not.toHaveBeenCalled();
  });
});

// ---------------------------------------------------------------------------
// El tope de gasto. Una sola llave de DeepSeek y una de Anthropic, compartidas
// entre todos: lo que importa es que el freno llegue ANTES de pagar.
// Ver docs/HU-tope-de-gasto-por-persona.md.
// ---------------------------------------------------------------------------

import { DEFAULT_MONTHLY_LIMIT } from "@/lib/ai/quota";

describe("Given I have used up this month's AI recipes", () => {
  beforeEach(() => {
    db.aiGeneration.count.mockResolvedValue(DEFAULT_MONTHLY_LIMIT);
  });

  it("when I ask for another recipe, then it refuses with 429 and the model is never called", async () => {
    const { POST } = await import("@/app/api/ai/generate/route");
    const res = await POST(post({ messages: [{ role: "user", content: "algo" }] }));
    expect(res.status).toBe(429);
    expect(await errorKeyOf(res)).toBe("api_error.monthly_limit_reached");
    // The whole point: refusing after the call has been paid for protects nothing.
    expect(ai.generateRecipe).not.toHaveBeenCalled();
  });

  it("when I paste a recipe to import, then nothing is sent to the model", async () => {
    const { POST } = await import("@/app/api/ai/parse-recipe/route");
    const res = await POST(post({ text: "200 g de pasta" }));
    expect(res.status).toBe(429);
    expect(ai.parseRecipe).not.toHaveBeenCalled();
  });

  it("when I photograph my fridge, then nothing is sent to Anthropic either", async () => {
    // Anthropic is a separate key and a separate bill; the cap covers both.
    const { POST } = await import("@/app/api/ai/vision/route");
    const res = await POST(post({ image: "abc" }));
    expect(res.status).toBe(429);
    expect(ai.detectIngredientsFromImage).not.toHaveBeenCalled();
  });

  it("when I ask the AI to adjust a recipe of mine, then it is refused too", async () => {
    const { POST } = await import("@/app/api/recipes/[id]/adjust/route");
    db.recipe.findUnique.mockResolvedValue(mine({ ingredients: [] }));
    const res = await POST(post({ instruction: "dobla las porciones" }), ctx("r1"));
    expect(res.status).toBe(429);
    expect(ai.adjustRecipe).not.toHaveBeenCalled();
  });

  it("when I only read my own recipes, then nothing is in my way", async () => {
    // The cap is about spending, not about using the app.
    const { GET } = await import("@/app/api/recipes/route");
    db.recipe.findMany.mockResolvedValue([]);
    const res = await GET(get("http://localhost/api/recipes"));
    expect(res.status).toBe(200);
  });
});

describe("Given I am inside this month's allowance", () => {
  it("when I am one short of the limit, then the recipe is still generated", async () => {
    db.aiGeneration.count.mockResolvedValue(DEFAULT_MONTHLY_LIMIT - 1);
    ai.generateRecipe.mockResolvedValue({ title: "Pasta", draftId: "d1" });
    const { POST } = await import("@/app/api/ai/generate/route");
    const res = await POST(post({ messages: [{ role: "user", content: "algo" }] }));
    expect(res.status).toBe(200);
    expect(ai.generateRecipe).toHaveBeenCalled();
  });

  it("when the month is counted, then it counts MY calls since the first", async () => {
    db.aiGeneration.count.mockResolvedValue(0);
    ai.generateRecipe.mockResolvedValue({ title: "Pasta", draftId: "d1" });
    const { POST } = await import("@/app/api/ai/generate/route");
    await POST(post({ messages: [{ role: "user", content: "algo" }] }));
    expect(db.aiGeneration.count).toHaveBeenCalledWith({
      where: { userId: ME, createdAt: { gte: expect.any(Date) } },
    });
  });
});

describe("Given I ask what I have spent this month", () => {
  it("when I open Ajustes, then it answers with the count and the limit", async () => {
    db.aiGeneration.count.mockResolvedValue(7);
    const { GET } = await import("@/app/api/profile/usage/route");
    const res = await GET();
    expect(res.status).toBe(200);
    // Counted from AiGeneration, not from drafts: /api/drafts takes ten, so the
    // old number could never pass ten however much had been spent.
    expect(await res.json()).toEqual({ used: 7, limit: DEFAULT_MONTHLY_LIMIT });
  });
});

describe("Given a request that names the lists badly", () => {
  // Found by throwing junk at the route against a real Postgres. It was a 500
  // before today too: a malformed request reported as a broken app.
  it.each([
    ["null", null],
    ["un string suelto", "c1"],
    ["un número", 7],
    ["un objeto", { a: 1 }],
    ["un array con null adentro", [null]],
    ["un array con un número adentro", [7]],
  ])("when collectionIds is %s, then it answers 400 and not 500", async (_nombre, valor) => {
    const { PATCH } = await import("@/app/api/recipes/[id]/route");
    db.recipe.findUnique.mockResolvedValue(mine());
    const res = await PATCH(patch({ collectionIds: valor }), ctx("r1"));
    expect(res.status).toBe(400);
    expect(await errorKeyOf(res)).toBe("api_error.collection_ids_invalid");
    expect(db.recipeCollection.deleteMany).not.toHaveBeenCalled();
  });

  it("when collectionIds is a proper empty array, then it is accepted", async () => {
    const { PATCH } = await import("@/app/api/recipes/[id]/route");
    db.recipe.findUnique.mockResolvedValue(mine());
    db.collection.findMany.mockResolvedValue([]);
    db.recipeCollection.findMany.mockResolvedValue([]);
    db.recipe.update.mockResolvedValue(mine());
    const res = await PATCH(patch({ collectionIds: [] }), ctx("r1"));
    expect(res.status).toBe(200);
  });
});
