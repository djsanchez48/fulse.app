import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { translations, interpolate } from "../../src/lib/i18n";

// Rule #1: everything the user reads goes through t(). The sweep that found
// these lived in my head and kept missing the strings without accents
// ("Ajustes", "Guardada", "Opcionales. Se apilan sobre tu meta"). It lives here
// now. See docs/HU-deuda-i18n-codigo-muerto-y-tests.md.

const SPANISH_WORDS =
  /\b(el|la|los|las|un|una|unos|unas|de|del|al|que|qué|con|sin|por|para|en|es|son|está|están|tu|tus|mi|mis|se|lo|no|sí|más|menos|como|cuando|donde|pero|porque|esto|esta|este|hay|ser|tiene|tienes|puede|puedes|debe|guardar|borrar|eliminar|agregar|añadir|receta|recetas|lista|listas|ajustes|opcional|opcionales|guardada|cocinada|borrada|borrador|meta|porción|porciones|nueva|nuevo|nombre|gestionar|hagamos|cocina|cuerpo|objetivo|arreglo|ingrediente|paso|pasos|imagen|texto|fotos)\b/gi;

// Tailwind classes and paths: not prose.
const NOT_PROSE = /^[a-z0-9:_[\]/.-]+( [a-z0-9:_[\]/.-]+)*$/;
// BCP-47 locale tags ("es-CO", "en-US"): the uppercase region keeps them out of
// NOT_PROSE, and "es"/"en" are Spanish words, so they need saying out loud.
const LOCALE_TAG = /^[a-z]{2}(-[A-Za-z]{2,4})?$/;

// Rule #8 keeps these in Spanish on purpose.
const DELIBERATE = [
  "src/lib/i18n.ts",
  "src/lib/i18n-context.tsx",
  "src/lib/ai/", // the prompts ask the model for recipes in Spanish
  "src/app/api/recipes/[id]/analyze/route.ts", // ditto, inline (Spanish prompt)
  "src/app/layout.tsx", // server-rendered metadata; the language is in localStorage
];

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === "generated" ? [] : sourceFiles(path);
    return /\.tsx?$/.test(entry.name) ? [path] : [];
  });
}

describe("Given I switch the app to English", () => {
  it("when I read any screen, then no Spanish is baked into the code", () => {
    const offenders: string[] = [];
    for (const file of sourceFiles("src")) {
      if (DELIBERATE.some((d) => file.startsWith(d))) continue;
      readFileSync(file, "utf8").split("\n").forEach((line, i) => {
        const code = line.trim();
        if (code.startsWith("//") || code.startsWith("*")) return;
        for (const m of line.matchAll(/"([^"\n]{4,})"|'([^'\n]{4,})'|>([^<>{}\n]{4,})</g)) {
          const text = (m[1] ?? m[2] ?? m[3]).trim();
          if (/^(https?|@\/|\.\/|\/|api_error\.)/.test(text) || NOT_PROSE.test(text) || LOCALE_TAG.test(text)) continue;
          const hits = text.match(SPANISH_WORDS) ?? [];
          // Two words, or one in something short. A long English string with a
          // stray "no" in it is not Spanish — that false positive is how the AI
          // prompts kept getting flagged.
          if (hits.length >= 2 || (hits.length === 1 && text.length <= 30)) {
            offenders.push(`${file}:${i + 1}  ${text.slice(0, 60)}`);
          }
        }
      });
    }
    expect(offenders).toEqual([]);
  });

  it("when a string takes a value, then the hole is filled and not left visible", () => {
    expect(interpolate("{n} porciones", { n: 4 })).toBe("4 porciones");
    expect(interpolate("hola")).toBe("hola");
    // A hole with no value stays written: a visible {n} is a bug report, an
    // "undefined" on screen is just confusing.
    expect(interpolate("{n} porciones", {})).toBe("{n} porciones");
  });

  it("when I read a date, then it is formatted in the language I chose", () => {
    // A hardcoded "es-CO" slips past the prose sweep, because a locale tag is
    // not prose — but it still puts "24 dic" on an English screen.
    const hardcoded: string[] = [];
    for (const file of sourceFiles("src")) {
      readFileSync(file, "utf8").split("\n").forEach((line, i) => {
        if (/toLocale(Date|Time)?String\(\s*["'`]/.test(line)) {
          hardcoded.push(`${file}:${i + 1}`);
        }
      });
    }
    expect(hardcoded).toEqual([]);
  });

  it("when a screen asks for a key, then the key exists", () => {
    // A typo in t("settings.kichen_help") renders the key itself on screen.
    const known = new Set(Object.keys(translations.es));
    const unknown: string[] = [];
    for (const file of sourceFiles("src")) {
      readFileSync(file, "utf8").split("\n").forEach((line, i) => {
        for (const m of line.matchAll(/\bt\(\s*"([a-z_]+\.[a-z_]+)"/g)) {
          if (!known.has(m[1])) unknown.push(`${file}:${i + 1}  ${m[1]}`);
        }
      });
    }
    expect(unknown).toEqual([]);
  });

  it("when a key exists in Spanish, then it exists in English too", () => {
    const missing = Object.keys(translations.es).filter(
      (k) => !(k in translations.en),
    );
    expect(missing).toEqual([]);
    expect(Object.keys(translations.en).filter((k) => !(k in translations.es))).toEqual([]);
  });
});
