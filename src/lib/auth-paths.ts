/** Routes served without a session. Everything else requires the cookie. */
export const PUBLIC_PATHS = [
  "/acceso",
  "/manifest.json",
  "/sw.js",
  "/favicon.ico",
];

/**
 * Static files at the root only, which is where Next serves /public.
 * Checking the extension on any path opened a session bypass:
 * /api/recipes/<id>.png answered 404 instead of 401, and /recipes/x.png gave 200.
 */
const ROOT_STATIC_FILE = /^\/[^/]+\.(svg|png|ico|woff2|webmanifest)$/;

export function isPublicPath(pathname: string): boolean {
  if (PUBLIC_PATHS.includes(pathname)) return true;
  if (pathname.startsWith("/_next/")) return true;
  // Auth.js's own endpoints (signin, callback, session, csrf, signout).
  // They have to be public or login would block itself; Auth.js handles their
  // security, and what decides whether you get in is the callback's allowlist.
  if (pathname === "/api/auth" || pathname.startsWith("/api/auth/")) return true;
  // Recipes shared by link. This prefix only: the page is read-only, built from
  // an allowlist of fields, and triggers nothing AI-related.
  if (pathname.startsWith("/r/")) return true;
  if (ROOT_STATIC_FILE.test(pathname)) return true;
  return false;
}
