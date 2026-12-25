import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

// The cap is only worth anything if it covers every route that spends money.
// A new AI route added next month will not remember to ask for it, so this
// reads the source instead of trusting anyone to remember.
//
// See docs/HU-tope-de-gasto-por-persona.md.

const API = join(__dirname, "../../src/app/api");

function routesUnder(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) routesUnder(full, out);
    else if (entry === "route.ts") out.push(full);
  }
  return out;
}

const ROUTES = routesUnder(API).map((path) => ({
  rel: path.slice(join(__dirname, "../../src").length + 1),
  source: readFileSync(path, "utf8"),
}));

/** Anything that reaches a model somebody is billed for. */
const COSTS_MONEY = [
  "@/lib/ai/recipe-generator",
  "@/lib/ai/recipe-parser",
  "@/lib/ai/recipe-adjuster",
  "@/lib/ai/vision",
  "@/lib/deepseek",
  "@anthropic-ai/sdk",
  "deepseek.chat",
];

describe("Given a route that spends money on a model", () => {
  it("when it runs, then it checks the cap first", () => {
    const caras = ROUTES.filter(({ source }) => COSTS_MONEY.some((m) => source.includes(m)));
    // Six today: generar, interpretar texto, leer una foto, ver la nevera,
    // ajustar y analizar. If this ever reads zero the rule has gone blind.
    expect(caras.length).toBeGreaterThanOrEqual(6);

    const sinTope = caras
      .filter(({ source }) => !source.includes("overMonthlyQuota"))
      .map(({ rel }) => `${rel}: llama a un modelo y no mira el tope`);

    expect(sinTope).toEqual([]);
  });

  it("when it spends, then it leaves a trace that the cap can count", () => {
    // A call with no AiGeneration row is spend the cap cannot see. Routes that
    // delegate to a lib are covered by the lib's own record, so only the ones
    // that talk to a provider inline have to write it themselves.
    const enLinea = ROUTES.filter(
      ({ source }) => source.includes("deepseek.chat") || source.includes("anthropic.messages"),
    );
    expect(enLinea.length).toBeGreaterThanOrEqual(1);

    const sinRastro = enLinea
      .filter(({ source }) => !source.includes("aiGeneration.create"))
      .map(({ rel }) => `${rel}: llama al proveedor y no registra el gasto`);

    expect(sinRastro).toEqual([]);
  });
});

describe("Given the libraries that call a provider", () => {
  it("when any of them spends, then it records who spent it", () => {
    const AI = join(__dirname, "../../src/lib/ai");
    const libs = readdirSync(AI)
      .filter((f) => f.endsWith(".ts") && !f.startsWith("quota"))
      .map((f) => ({ rel: `lib/ai/${f}`, source: readFileSync(join(AI, f), "utf8") }))
      .filter(({ source }) => source.includes("deepseek.chat") || source.includes("anthropic.messages"));

    expect(libs.length).toBeGreaterThanOrEqual(3);

    // Scoped to the call's own parentheses. A window of N characters is not
    // enough: `lazyCleanupDrafts(userId)` sits a few lines below one of these
    // and satisfied a loose match while the record itself had no owner.
    const sinDueno = libs
      .filter(({ source }) => {
        const at = source.indexOf("aiGeneration.create(");
        if (at === -1) return true;
        const open = at + "aiGeneration.create".length;
        let depth = 0;
        for (let i = open; i < source.length; i++) {
          if (source[i] === "(") depth++;
          else if (source[i] === ")" && --depth === 0) {
            return !source.slice(open, i + 1).includes("userId");
          }
        }
        return true;
      })
      .map(({ rel }) => `${rel}: registra el gasto sin decir de quién es`);

    expect(sinDueno).toEqual([]);
  });
});
