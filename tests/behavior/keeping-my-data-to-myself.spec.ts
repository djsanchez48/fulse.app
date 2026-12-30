import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

// The runtime cases live in calling-the-api.spec.ts: they prove that today's
// code keeps one person out of another's data. This file is about tomorrow's.
//
// A filter that nobody remembers to write is not a defence. These rules read
// the source and fail on the shapes that leak, so the net holds for queries
// that do not exist yet.
//
// See docs/HU-separar-datos-por-usuario.md.

const SRC = join(__dirname, "../../src");

function filesUnder(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir)) {
    if (entry === "generated") continue;
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) filesUnder(full, out);
    else if (/\.tsx?$/.test(entry)) out.push(full);
  }
  return out;
}

const ALL = filesUnder(SRC).map((path) => ({
  path,
  rel: path.slice(SRC.length + 1),
  source: readFileSync(path, "utf8"),
}));

/** Models that belong to one person. */
const PERSONAL = ["recipe", "collection", "generationDraft", "userProfile", "preferenceEvent", "aiGeneration", "restaurant"];
/** Models with no owner of their own: they inherit one through the recipe. */
const THROUGH_RECIPE = ["recipeIngredient", "recipeCollection"];
/** Operations that can reach many rows at once, which is where a leak is worst. */
const WIDE = ["findMany", "deleteMany", "updateMany", "count", "groupBy", "aggregate"];

/** The text of one call, from the opening paren to its match. */
function callAt(source: string, open: number): string {
  let depth = 0;
  for (let i = open; i < source.length; i++) {
    if (source[i] === "(") depth++;
    else if (source[i] === ")" && --depth === 0) return source.slice(open, i + 1);
  }
  return source.slice(open);
}

function wideCalls() {
  const found: { rel: string; call: string; model: string; op: string; prefix: string }[] = [];
  for (const { rel, source } of ALL) {
    for (const model of [...PERSONAL, ...THROUGH_RECIPE]) {
      for (const op of WIDE) {
        // `tx.` too: a call inside $transaction is still a call, and one of
        // them is exactly where the last `id: "main"` had been hiding.
        for (const prefix of ["prisma", "tx"]) {
        const needle = `${prefix}.${model}.${op}(`;
        let from = 0;
        for (;;) {
          const at = source.indexOf(needle, from);
          if (at === -1) break;
          found.push({ rel, model, op, prefix, call: callAt(source, at + needle.length - 1) });
          from = at + needle.length;
        }
        }
      }
    }
  }
  return found;
}

describe("Given a query that can reach many rows at once", () => {
  it("when it touches something personal, then it names an owner", () => {
    const calls = wideCalls();
    // If this drops to zero the rule has stopped looking and proves nothing.
    expect(calls.length).toBeGreaterThan(10);

    const leaky = calls.filter(({ model, call }) => {
      if (call.includes("userId")) return false;
      // The join tables carry no owner; filtering by the recipe is the owner.
      if (THROUGH_RECIPE.includes(model) && (call.includes("recipeId") || call.includes("recipe:"))) return false;
      return true;
    });

    expect(
      leaky.map((l) => `${l.rel}: ${l.prefix}.${l.model}.${l.op}(…) sin dueño`),
    ).toEqual([]);
  });
});

describe("Given a record looked up by its id alone", () => {
  it("when the id belongs to something personal, then the file compares the owner", () => {
    const sospechosos = ALL.filter(({ source }) =>
      PERSONAL.some((model) =>
        new RegExp(`prisma\\.${model}\\.findUnique\\(\\{\\s*where:\\s*\\{\\s*id[,\\s}]`).test(source),
      ),
    );
    // An id is guessable and shareable; without the comparison it is a key to
    // somebody else's data.
    expect(sospechosos.length).toBeGreaterThan(3);

    const sinComparar = sospechosos
      .filter(({ source }) => !source.includes("userId !== user.id"))
      .map(({ rel }) => `${rel}: busca por id y nunca compara el dueño`);

    expect(sinComparar).toEqual([]);
  });
});

describe("Given an API route", () => {
  // Ingredients are a shared catalogue, not anybody's data: "tomate" is the
  // same tomato for everyone. Anything else added here needs the same kind of
  // reason written down.
  const SIN_DUENO = ["app/api/ingredients/route.ts", "app/api/auth/[...nextauth]/route.ts"];

  it("when it runs, then it knows who is asking", () => {
    const rutas = ALL.filter(({ rel }) => rel.startsWith("app/api/") && rel.endsWith("route.ts"));
    expect(rutas.length).toBeGreaterThan(15);

    const anonimas = rutas
      .filter(({ rel }) => !SIN_DUENO.includes(rel))
      .filter(({ source }) => !source.includes("currentUser()"))
      .map(({ rel }) => `${rel}: no llama currentUser()`);

    expect(anonimas).toEqual([]);
  });
});

describe("Given the profile that used to be one single row", () => {
  it("when the code runs, then the shared id is gone for good", () => {
    // `id: "main"` was the default on UserProfile. While it existed, a new
    // person inherited somebody else's allergies, health data and onboarding.
    const quedan = ALL.filter(({ source }) => /id:\s*"main"/.test(source)).map(({ rel }) => rel);
    expect(quedan).toEqual([]);
  });

  it("when the schema is read, then every personal model carries an owner", () => {
    const schema = readFileSync(join(__dirname, "../../prisma/schema.prisma"), "utf8");
    const bloques = Object.fromEntries(
      [...schema.matchAll(/model (\w+) \{([\s\S]*?)\n\}/g)].map((m) => [m[1], m[2]]),
    );

    for (const modelo of ["Recipe", "Collection", "UserProfile", "GenerationDraft", "PreferenceEvent", "AiGeneration", "Restaurant"]) {
      expect(bloques[modelo], `falta el modelo ${modelo}`).toBeDefined();
      expect(bloques[modelo], `${modelo} no tiene userId`).toMatch(/userId\s+String/);
    }

    // Global uniqueness on a list name would make the second person to create
    // "Pollo" collide with a list they cannot even see.
    // Anchored to the start of a line: a commented-out `// @@unique(...)`
    // still contains the text and would otherwise sail through.
    expect(bloques.Collection).toMatch(/^\s*@@unique\(\[userId, name\]\)/m);
    expect(bloques.Collection).not.toMatch(/name\s+String\s+@unique/);
  });
});
