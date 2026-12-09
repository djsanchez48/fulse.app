import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { translations, t } from "@/lib/i18n";
import type { TranslationKey } from "@/lib/i18n";
import { apiErrorKey } from "@/lib/api-error";

function routeFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((entry) => {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) return routeFiles(full);
    return entry === "route.ts" ? [full] : [];
  });
}

describe("Given a request to the API fails", () => {
  it("when the route answers with a key, then the user sees a sentence in their language", () => {
    const payload = { error: "api_error.recipe_not_found" };
    expect(t("es", apiErrorKey(payload) as TranslationKey)).toBe("Receta no encontrada");
    expect(t("en", apiErrorKey(payload) as TranslationKey)).toBe("Recipe not found");
  });

  it("when the body is empty or malformed, then the user sees the generic message, never a blank", () => {
    for (const payload of [null, undefined, {}, { error: null }, { error: 42 }, "boom"]) {
      const key = apiErrorKey(payload);
      expect(key).toBe("api_error.generic");
      expect(t("es", key as TranslationKey)).toBe("Algo salió mal. Intentá de nuevo.");
    }
  });

  it("when a route still answers with Spanish prose, then that prose is not shown as if it were a key", () => {
    // The old contract. If some route is ever missed, the user gets the generic
    // message instead of a sentence the i18n system never saw.
    expect(apiErrorKey({ error: "Receta no encontrada" })).toBe("api_error.generic");
  });

  it("then every key the API routes can answer with exists in both languages", () => {
    const keys = new Set<string>();
    for (const file of routeFiles("src/app/api")) {
      for (const m of readFileSync(file, "utf8").matchAll(/"(api_error\.[a-z_]+)"/g)) {
        keys.add(m[1]);
      }
    }
    // Guards against the regression this contract exists to prevent: adding a
    // route error without its translation, which would print a raw key.
    expect(keys.size).toBeGreaterThan(30);
    for (const key of keys) {
      expect(translations.es, `falta ${key} en es`).toHaveProperty(key);
      expect(translations.en, `falta ${key} en en`).toHaveProperty(key);
    }
  });

  it("then no API route answers with a hardcoded Spanish sentence", () => {
    const offenders: string[] = [];
    for (const file of routeFiles("src/app/api")) {
      for (const m of readFileSync(file, "utf8").matchAll(/error: "([^"]+)"/g)) {
        if (!m[1].startsWith("api_error.")) offenders.push(`${file}: ${m[1]}`);
      }
    }
    expect(offenders).toEqual([]);
  });
});
