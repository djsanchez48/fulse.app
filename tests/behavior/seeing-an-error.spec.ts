import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { translations, t } from "@/lib/i18n";
import type { TranslationKey } from "@/lib/i18n";
import { apiErrorKey } from "@/lib/api-error";

/**
 * Everything that can answer a request with an error: the API routes and the
 * proxy, which rejects a request without a session before any route runs. The
 * proxy used to be left out, and that is exactly where a Spanish sentence
 * survived the migration.
 */
function errorSources(): string[] {
  return [...routeFiles("src/app/api"), "src/proxy.ts"];
}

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

  it("then every key the API can answer with exists in both languages", () => {
    const keys = new Set<string>();
    for (const file of errorSources()) {
      for (const m of readFileSync(file, "utf8").matchAll(/"(api_error\.[a-z_]+)"/g)) {
        keys.add(m[1]);
      }
    }
    // Guards against the regression this contract exists to prevent: adding a
    // route error without its translation, which would print a raw key.
    expect(keys.size).toBeGreaterThan(30);
    for (const key of keys) {
      expect(translations.es, `missing ${key} in es`).toHaveProperty(key);
      expect(translations.en, `missing ${key} in en`).toHaveProperty(key);
    }
  });

  it("then nothing answering a request uses a hardcoded Spanish sentence", () => {
    const offenders: string[] = [];
    for (const file of errorSources()) {
      for (const m of readFileSync(file, "utf8").matchAll(/error: "([^"]+)"/g)) {
        if (!m[1].startsWith("api_error.")) offenders.push(`${file}: ${m[1]}`);
      }
    }
    expect(offenders).toEqual([]);
  });
});
