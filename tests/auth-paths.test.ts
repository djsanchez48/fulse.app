import { describe, it, expect } from "vitest";
import { isPublicPath } from "@/lib/auth-paths";

describe("isPublicPath — routes that must be public", () => {
  it("lets the sign-in screen through", () => {
    expect(isPublicPath("/acceso")).toBe(true);
  });

  it("lets the Auth.js endpoints through (otherwise login blocks itself)", () => {
    for (const p of [
      "/api/auth/signin",
      "/api/auth/signin/google",
      "/api/auth/callback/google",
      "/api/auth/session",
      "/api/auth/csrf",
      "/api/auth/signout",
      "/api/auth/providers",
    ]) {
      expect(isPublicPath(p), p).toBe(true);
    }
  });

  it("lets through what the PWA needs", () => {
    expect(isPublicPath("/manifest.json")).toBe(true);
    expect(isPublicPath("/sw.js")).toBe(true);
    expect(isPublicPath("/favicon.ico")).toBe(true);
    expect(isPublicPath("/icon-192.png")).toBe(true);
    expect(isPublicPath("/icon-512.png")).toBe(true);
  });

  it("lets the Next assets through", () => {
    expect(isPublicPath("/_next/static/chunks/main.js")).toBe(true);
  });
});

describe("isPublicPath — extension bypass (regression)", () => {
  // The extension used to be checked on any path: /api/recipes/x.png answered
  // 404 instead of 401 because the middleware never even ran.
  it("does NOT let API routes with an image extension through", () => {
    expect(isPublicPath("/api/recipes/abc.png")).toBe(false);
    expect(isPublicPath("/api/recipes/abc.svg")).toBe(false);
    expect(isPublicPath("/api/profile/x.ico")).toBe(false);
    expect(isPublicPath("/api/ai/vision.woff2")).toBe(false);
  });

  it("does NOT let pages with an image extension through", () => {
    expect(isPublicPath("/recipes/abc.png")).toBe(false);
    expect(isPublicPath("/settings/x.svg")).toBe(false);
  });

  it("does NOT let nested routes that mimic a static file through", () => {
    expect(isPublicPath("/a/b/c.png")).toBe(false);
  });
});

describe("isPublicPath — protected routes", () => {
  it("requires a session on ordinary routes", () => {
    for (const p of ["/", "/recipes", "/recipes/abc", "/settings", "/pantry", "/memoria"]) {
      expect(isPublicPath(p), p).toBe(false);
    }
  });

  it("requires a session across the API except the Auth.js prefix", () => {
    for (const p of ["/api/recipes", "/api/drafts", "/api/profile", "/api/ai/vision", "/api/ai/ocr-recipe"]) {
      expect(isPublicPath(p), p).toBe(false);
    }
  });

  it("does not confuse a route that merely starts like /api/auth", () => {
    expect(isPublicPath("/api/authorize")).toBe(false);
    expect(isPublicPath("/api/auth-bypass")).toBe(false);
  });
});

describe("isPublicPath — recipes shared by link", () => {
  it("lets a recipe public page through", () => {
    expect(isPublicPath("/r/AbC123_xyz-456")).toBe(true);
  });

  it("opening /r/ does NOT open anything else", () => {
    for (const p of [
      "/recipes",              // my recipes stays private
      "/recipes/abc",
      "/rx/abc",               // look-alike prefix
      "/recetas/abc",
      "/api/recipes",          // the API stays closed
      "/api/recipes/abc/share",
      "/api/ai/generate",      // la IA nunca se abre: cuesta dinero
      "/r",                    // sin token no hay nada que mostrar
      "/settings",
    ]) {
      expect(isPublicPath(p), p).toBe(false);
    }
  });
});
