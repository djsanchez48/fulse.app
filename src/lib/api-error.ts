/**
 * API routes answer with an i18n key, not a sentence: `{ error: "api_error.x" }`.
 *
 * They used to return Spanish prose, which the client printed as-is. That broke
 * rule #1 (no hardcoded user-visible text) and meant the app could never show an
 * error in any language other than Spanish, however the UI was set.
 *
 * Anything unexpected — a route that still returns prose, an empty body, a
 * network failure — collapses into the generic key, so the user never sees a raw
 * key or a half-translated sentence on screen.
 */
export function apiErrorKey(payload: unknown): string {
  const raw = (payload as { error?: unknown } | null | undefined)?.error;
  return typeof raw === "string" && raw.startsWith("api_error.")
    ? raw
    : "api_error.generic";
}
