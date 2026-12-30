import { describe, it, expect, beforeAll, beforeEach, vi } from "vitest";
import type { PrismaClient } from "@/generated/prisma/client";

// The rest of the suite fakes Prisma, so it can only check the `where` clauses
// somebody wrote. This file runs the real routes against a real PostgreSQL —
// in memory, booted by tests/db/setup.ts — because some of what matters lives
// in the database and nowhere else: that a unique constraint lets two people
// each have a "Pollo" list, that deleting a person takes their rows and nobody
// else's, and that a refused edit really did leave the other person's row alone.
//
// Everything is in one file on purpose: vitest runs files in parallel and they
// would otherwise truncate the tables out from under each other.
//
// See docs/HU-separar-datos-por-usuario.md.

const quien = vi.hoisted(() => ({ currentUser: vi.fn() }));

vi.mock("@/lib/prisma", async () => {
  const { PrismaClient: PC } = await import("@/generated/prisma/client");
  const { PrismaPg: PP } = await import("@prisma/adapter-pg");
  const { TEST_DB_URL } = await import("../db/url");
  // max: 1 — PGlite serialises queries, so a pool fights itself.
  return { prisma: new PC({ adapter: new PP({ connectionString: TEST_DB_URL, max: 1 }) }) };
});

vi.mock("@/lib/auth/current-user", () => ({
  currentUser: quien.currentUser,
  unauthorized: () =>
    new Response(JSON.stringify({ error: "api_error.unauthorized" }), { status: 401 }),
}));

// The models are faked: this file is about the database, not about spending money.
vi.mock("@/lib/ai/recipe-generator", () => ({ generateRecipe: vi.fn() }));
vi.mock("@/lib/ai/recipe-parser", () => ({ parseRecipe: vi.fn() }));
vi.mock("@/lib/ai/vision", () => ({ detectIngredientsFromImage: vi.fn() }));
vi.mock("@/lib/ai/recipe-adjuster", () => ({ adjustRecipe: vi.fn() }));

const post = (b: unknown, u = "http://localhost/api") =>
  new Request(u, { method: "POST", body: JSON.stringify(b), headers: { "content-type": "application/json" } }) as never;
const patch = (b: unknown, u = "http://localhost/api") =>
  new Request(u, { method: "PATCH", body: JSON.stringify(b), headers: { "content-type": "application/json" } }) as never;
const get = (u = "http://localhost/api") => new Request(u) as never;
const ctx = (id: string) => ({ params: Promise.resolve({ id }) });

let db!: PrismaClient;
let ana = "";
let beto = "";
const asAna = () => quien.currentUser.mockResolvedValue({ id: ana, email: "ana@local.test" });
const asBeto = () => quien.currentUser.mockResolvedValue({ id: beto, email: "beto@local.test" });

beforeAll(async () => {
  db = (await import("@/lib/prisma")).prisma as unknown as PrismaClient;
  const where = await db.$queryRawUnsafe<{ db: string }[]>("select current_database() as db");
  expect(where[0].db).toBe("postgres");
});

beforeEach(async () => {
  await db.$executeRawUnsafe(
    `TRUNCATE "RecipeIngredient","RecipeCollection","Recipe","Collection","GenerationDraft","PreferenceEvent","AiGeneration","UserProfile","Ingredient","Restaurant","User" CASCADE`,
  );
  ana = (await db.user.create({ data: { email: "ana@local.test", name: "Ana" } })).id;
  beto = (await db.user.create({ data: { email: "beto@local.test", name: "Beto" } })).id;
  asAna();
});

describe("Given two people using the same app", () => {
  it("when each saves a recipe, then neither of them sees the other's", async () => {
    const { POST, GET } = await import("@/app/api/recipes/route");
    asAna();
    await POST(post({ title: "Pasta de Ana", steps: ["uno"], ingredients: [{ name: "pasta" }] }));
    asBeto();
    await POST(post({ title: "Arroz de Beto", steps: ["uno"], ingredients: [{ name: "arroz" }] }));

    asAna();
    const hers = await (await GET(get("http://localhost/api/recipes"))).json();
    asBeto();
    const his = await (await GET(get("http://localhost/api/recipes"))).json();

    expect(hers.map((r: { title: string }) => r.title)).toEqual(["Pasta de Ana"]);
    expect(his.map((r: { title: string }) => r.title)).toEqual(["Arroz de Beto"]);
    expect(await db.recipe.count()).toBe(2);
  });

  it("when one tries to edit or delete the other's recipe, then the stored row is untouched", async () => {
    asBeto();
    const { POST } = await import("@/app/api/recipes/route");
    const his = await (await POST(post({ title: "De Beto", steps: ["uno"], ingredients: [{ name: "arroz" }] }))).json();

    asAna();
    const { PATCH, DELETE } = await import("@/app/api/recipes/[id]/route");
    expect((await PATCH(patch({ title: "Secuestrada" }), ctx(his.id))).status).toBe(404);
    expect((await DELETE(get(), ctx(his.id))).status).toBe(404);

    const stored = await db.recipe.findUnique({ where: { id: his.id } });
    expect(stored?.title).toBe("De Beto");
    expect(stored?.userId).toBe(beto);
  });

  it("when both name a list 'Pollo', then the database accepts both", async () => {
    // The constraint lives in Postgres, so only Postgres can answer this.
    const { POST } = await import("@/app/api/collections/route");
    asAna();
    const a = await POST(post({ name: "Pollo" }));
    asBeto();
    const b = await POST(post({ name: "Pollo" }));
    expect([a.status, b.status]).toEqual([201, 201]);
    expect(await db.collection.count({ where: { name: "Pollo" } })).toBe(2);
  });

  it("when the same person names two lists 'Pollo', then the second one is refused", async () => {
    const { POST } = await import("@/app/api/collections/route");
    expect((await POST(post({ name: "Pollo" }))).status).toBe(201);
    expect((await POST(post({ name: "Pollo" }))).status).toBe(409);
    expect(await db.collection.count()).toBe(1);
  });

  it("when one files her recipe into the other's list, then it is not filed", async () => {
    const his = await db.collection.create({ data: { name: "De Beto", userId: beto } });
    const { POST } = await import("@/app/api/recipes/route");
    const hers = await (await POST(post({ title: "De Ana", steps: ["uno"], ingredients: [{ name: "pasta" }] }))).json();
    const { PATCH } = await import("@/app/api/recipes/[id]/route");
    await PATCH(patch({ collectionIds: [his.id] }), ctx(hers.id));
    expect(await db.recipeCollection.count()).toBe(0);
  });

  it("when one asks the app to forget her, then the other's memory survives", async () => {
    await db.preferenceEvent.createMany({
      data: [
        { type: "recipe_saved", entity: "ingredient", value: "pasta", weight: 2, userId: ana },
        { type: "recipe_saved", entity: "ingredient", value: "arroz", weight: 2, userId: beto },
      ],
    });
    await db.userProfile.create({ data: { userId: ana } });
    await db.userProfile.create({ data: { userId: beto } });

    const { DELETE } = await import("@/app/api/profile/memory/route");
    expect((await DELETE()).status).toBe(200);

    expect(await db.preferenceEvent.count({ where: { userId: ana } })).toBe(0);
    expect(await db.preferenceEvent.count({ where: { userId: beto } })).toBe(1);
  });

  it("when one of them is removed, then her rows go and nobody else's do", async () => {
    await db.recipe.create({ data: { title: "x", steps: [], userId: ana } });
    await db.recipe.create({ data: { title: "y", steps: [], userId: beto } });
    await db.user.delete({ where: { id: ana } });
    expect(await db.recipe.count()).toBe(1);
    expect((await db.recipe.findFirst())?.userId).toBe(beto);
  });
});

describe("Given somebody puts another person's id in the request body", () => {
  it("when they create a recipe, then it is still saved as theirs", async () => {
    const { POST } = await import("@/app/api/recipes/route");
    const res = await POST(post({
      title: "Plantada", steps: ["uno"], ingredients: [{ name: "pasta" }],
      userId: beto, user: { connect: { id: beto } },
    }));
    expect(res.status).toBe(201);
    expect((await db.recipe.findFirst())?.userId).toBe(ana);
  });

  it("when they edit their own recipe, then the owner cannot be handed over", async () => {
    const r = await db.recipe.create({ data: { title: "Mía", steps: [], userId: ana } });
    const { PATCH } = await import("@/app/api/recipes/[id]/route");
    await PATCH(patch({ title: "Mía 2", userId: beto }), ctx(r.id));
    expect((await db.recipe.findUnique({ where: { id: r.id } }))?.userId).toBe(ana);
  });

  it("when they create a list, then it is still theirs", async () => {
    const { POST } = await import("@/app/api/collections/route");
    await POST(post({ name: "Plantada", userId: beto }));
    expect((await db.collection.findFirst())?.userId).toBe(ana);
  });
});

describe("Given a new person opens the app for the first time", () => {
  it("when they look at their profile, then they inherit nothing from anybody", async () => {
    // The trap that used to be here: UserProfile had `id @default("main")`, so
    // the second person would have read the first one's allergies, health data
    // and finished onboarding as their own.
    asAna();
    const { PUT, GET } = await import("@/app/api/profile/route");
    await PUT(patch({ allergies: ["maní"], onboardingCompletedAt: new Date().toISOString() }));

    asBeto();
    const theirs = await (await GET()).json();
    expect(theirs.allergies).toEqual([]);
    expect(theirs.onboardingCompletedAt).toBeNull();
    expect(await db.userProfile.count()).toBe(2);
  });

  it("when two of their first requests arrive at once, then only one account is made", async () => {
    const email = "nueva@local.test";
    const upsert = () => db.user.upsert({ where: { email }, update: {}, create: { email } });
    const made = await Promise.all([upsert(), upsert(), upsert()]);
    expect(new Set(made.map((u) => u.id)).size).toBe(1);
    expect(await db.user.count({ where: { email } })).toBe(1);
  });
});

describe("Given a recipe shared by a public link", () => {
  it("when anybody opens the link, then the recipe is found without a session", async () => {
    // What src/app/r/[token]/page.tsx does. The token IS the authorisation, so
    // asking for a session here would break every link already handed out.
    const r = await db.recipe.create({
      data: { title: "Compartida", steps: ["uno"], userId: beto, shareToken: "tok_abc", sharedAt: new Date() },
    });
    const found = await db.recipe.findUnique({
      where: { shareToken: "tok_abc" },
      include: { ingredients: { include: { ingredient: true } } },
    });
    expect(found?.id).toBe(r.id);
  });

  it("when the link is revoked, then it stops resolving", async () => {
    await db.recipe.create({ data: { title: "x", steps: [], userId: ana, shareToken: "tok_viejo" } });
    await db.recipe.updateMany({ where: { shareToken: "tok_viejo" }, data: { shareToken: null, sharedAt: null } });
    expect(await db.recipe.findUnique({ where: { shareToken: "tok_viejo" } })).toBeNull();
  });
});

describe("Given this month's spending", () => {
  it("when it is counted, then last month's calls are not in it", async () => {
    const { monthlyUsage } = await import("@/lib/ai/quota-guard");
    const lastMonth = new Date();
    lastMonth.setMonth(lastMonth.getMonth() - 1, 15);
    await db.aiGeneration.create({ data: { provider: "deepseek", model: "m", userId: ana, createdAt: lastMonth } });
    await db.aiGeneration.create({ data: { provider: "deepseek", model: "m", userId: ana } });
    expect((await monthlyUsage(ana)).used).toBe(1);
  });

  it("when it is counted, then both bills are in it", async () => {
    // DeepSeek and Anthropic are separate keys and separate bills.
    const { monthlyUsage } = await import("@/lib/ai/quota-guard");
    await db.aiGeneration.create({ data: { provider: "deepseek", model: "m", userId: ana } });
    await db.aiGeneration.create({ data: { provider: "anthropic", model: "m", userId: ana } });
    expect((await monthlyUsage(ana)).used).toBe(2);
  });

  it("when one person has used theirs up, then the other is unaffected", async () => {
    const { monthlyUsage } = await import("@/lib/ai/quota-guard");
    await db.aiGeneration.createMany({
      data: Array.from({ length: 5 }, () => ({ provider: "deepseek", model: "deepseek-chat", userId: ana })),
    });
    expect((await monthlyUsage(ana)).used).toBe(5);
    expect((await monthlyUsage(beto)).used).toBe(0);
  });

  it("when somebody is past the limit, then every request is refused", async () => {
    const { overMonthlyQuota } = await import("@/lib/ai/quota-guard");
    const { DEFAULT_MONTHLY_LIMIT } = await import("@/lib/ai/quota");
    await db.aiGeneration.createMany({
      data: Array.from({ length: DEFAULT_MONTHLY_LIMIT + 5 }, () => ({ provider: "deepseek", model: "m", userId: ana })),
    });
    const answers = await Promise.all(Array.from({ length: 10 }, () => overMonthlyQuota(ana)));
    expect(answers.every((a) => a !== null)).toBe(true);
  });
});

describe("Given a recipe title full of awkward text", () => {
  it("when it is saved, then it comes back exactly and the table is still there", async () => {
    const { POST } = await import("@/app/api/recipes/route");
    const title = `Ñoquis "del abuelo" 🍝 '; DROP TABLE "Recipe"; --`;
    expect((await POST(post({ title, steps: ["ñam"], ingredients: [{ name: "ñoquis" }] }))).status).toBe(201);
    expect((await db.recipe.findFirst())?.title).toBe(title);
    expect(await db.recipe.count()).toBe(1);
  });

  it("when two people write the same ingredient differently, then the catalogue holds one", async () => {
    const { POST } = await import("@/app/api/recipes/route");
    await POST(post({ title: "A", steps: ["x"], ingredients: [{ name: "  TOMATE  " }] }));
    asBeto();
    await POST(post({ title: "B", steps: ["x"], ingredients: [{ name: "tomate" }] }));
    expect(await db.ingredient.count()).toBe(1);
  });
});

describe("Given two people keeping a list of places to eat", () => {
  it("when each adds one, then neither sees the other's", async () => {
    const { POST, GET } = await import("@/app/api/restaurants/route");
    asAna();
    await POST(post({ name: "Carmen", city: "Medellín" }));
    asBeto();
    await POST(post({ name: "Osaka", city: "Bogotá" }));

    asAna();
    const hers = await (await GET()).json();
    asBeto();
    const his = await (await GET()).json();

    expect(hers.map((r: { name: string }) => r.name)).toEqual(["Carmen"]);
    expect(his.map((r: { name: string }) => r.name)).toEqual(["Osaka"]);
    expect(await db.restaurant.count()).toBe(2);
  });

  it("when one opens the other's place by id, then it answers like it does not exist", async () => {
    const his = await db.restaurant.create({ data: { name: "De Beto", userId: beto } });
    asAna();
    const { GET } = await import("@/app/api/restaurants/[id]/route");
    const res = await GET(get(), ctx(his.id));
    expect(res.status).toBe(404);
  });

  it("when one edits or deletes the other's place, then the stored row is untouched", async () => {
    const his = await db.restaurant.create({
      data: { name: "De Beto", userId: beto, rating: 8, status: "visitado" },
    });
    asAna();
    const { PATCH, DELETE } = await import("@/app/api/restaurants/[id]/route");
    expect((await PATCH(patch({ name: "Secuestrado", rating: 1 }), ctx(his.id))).status).toBe(404);
    expect((await DELETE(get(), ctx(his.id))).status).toBe(404);

    const stored = await db.restaurant.findUnique({ where: { id: his.id } });
    expect(stored?.name).toBe("De Beto");
    expect(stored?.rating).toBe(8);
    expect(stored?.userId).toBe(beto);
  });

  it("when somebody puts the other's id in the body, then it is still saved as theirs", async () => {
    asAna();
    const { POST } = await import("@/app/api/restaurants/route");
    await POST(post({ name: "Plantado", userId: beto, user: { connect: { id: beto } } }));
    expect((await db.restaurant.findFirst())?.userId).toBe(ana);
  });

  it("when one of them is removed, then their places go and nobody else's do", async () => {
    await db.restaurant.create({ data: { name: "De Ana", userId: ana } });
    await db.restaurant.create({ data: { name: "De Beto", userId: beto } });
    await db.user.delete({ where: { id: ana } });
    expect(await db.restaurant.count()).toBe(1);
    expect((await db.restaurant.findFirst())?.userId).toBe(beto);
  });
});

describe("Given a place being added and rated", () => {
  it("when only a name is given, then it is accepted and waits to be visited", async () => {
    // The HU is explicit: a personal list that demands many fields ends empty.
    const { POST } = await import("@/app/api/restaurants/route");
    const res = await POST(post({ name: "Un sitio" }));
    expect(res.status).toBe(201);
    const stored = await db.restaurant.findFirst();
    expect(stored?.status).toBe("pendiente");
    expect(stored?.city).toBeNull();
    expect(stored?.rating).toBeNull();
  });

  it("when the name is missing or blank, then it is refused", async () => {
    const { POST } = await import("@/app/api/restaurants/route");
    for (const name of [undefined, "", "   ", 7, null]) {
      const res = await POST(post({ name }));
      expect(res.status).toBe(400);
    }
    expect(await db.restaurant.count()).toBe(0);
  });

  it("when the score is outside 1 to 10, then it is refused and nothing is stored", async () => {
    const { POST } = await import("@/app/api/restaurants/route");
    for (const rating of [0, 11, -3, "8"]) {
      expect((await POST(post({ name: "X", rating }))).status).toBe(400);
    }
    expect(await db.restaurant.count()).toBe(0);
  });

  it("when a price range is invented, then it is refused", async () => {
    const { POST } = await import("@/app/api/restaurants/route");
    expect((await POST(post({ name: "X", priceRange: "$$$$" }))).status).toBe(400);
  });

  it("when a place is marked visited, then the visit dates itself", async () => {
    const mine = await db.restaurant.create({ data: { name: "Mío", userId: ana } });
    expect(mine.lastVisitAt).toBeNull();
    const { PATCH } = await import("@/app/api/restaurants/[id]/route");
    await PATCH(patch({ status: "visitado" }), ctx(mine.id));
    const after = await db.restaurant.findUnique({ where: { id: mine.id } });
    expect(after?.lastVisitAt).not.toBeNull();
  });

  it("when an already-visited place is edited, then the visit date is left alone", async () => {
    const hace = new Date("2026-01-15T12:00:00Z");
    const mine = await db.restaurant.create({
      data: { name: "Mío", userId: ana, status: "visitado", lastVisitAt: hace },
    });
    const { PATCH } = await import("@/app/api/restaurants/[id]/route");
    await PATCH(patch({ rating: 9 }), ctx(mine.id));
    const after = await db.restaurant.findUnique({ where: { id: mine.id } });
    expect(after?.lastVisitAt?.toISOString()).toBe(hace.toISOString());
    expect(after?.rating).toBe(9);
  });

  it("when a status nobody recognises arrives, then it is stored as somewhere to go", async () => {
    const { POST } = await import("@/app/api/restaurants/route");
    await POST(post({ name: "X", status: "DROP TABLE" }));
    expect((await db.restaurant.findFirst())?.status).toBe("pendiente");
  });
});
