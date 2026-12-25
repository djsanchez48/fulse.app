import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import {
  BOTTOM_BAR_CLASS,
  CONTENT_CLASS,
  SHELL_CLASS,
  TOP_BAR_CLASS,
  hidesAppChrome,
} from "../../src/lib/layout/app-shell";

// David saw the bottom bar painted in the middle of a recipe, on the app
// installed on his iPhone, and it stayed there while he scrolled. The fix was to
// stop the bar from being `fixed`, so these specs guard the shape of the layout,
// not a function. See docs/HU-barra-navegacion-ios.md.

const read = (path: string) => readFileSync(path, "utf8");

function pageSources(): Array<[string, string]> {
  const found: Array<[string, string]> = [];
  const walk = (dir: string) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) walk(path);
      else if (entry.name === "page.tsx") found.push([path, read(path)]);
    }
  };
  walk("src/app");
  return found;
}

describe("Given the app installed on an iPhone, scrolling a long recipe", () => {
  it("when the content scrolls, then neither bar is anchored to the viewport", () => {
    for (const bar of [BOTTOM_BAR_CLASS, TOP_BAR_CLASS]) {
      expect(bar).not.toMatch(/\b(fixed|absolute)\b/);
      expect(bar).toMatch(/\bsticky\b/);
    }
    expect(read("src/components/layout/navbar.tsx")).not.toMatch(/\bfixed\b/);
  });

  it("when the bar sits at the bottom, then it clears the home indicator", () => {
    expect(BOTTOM_BAR_CLASS).toContain("pb-[env(safe-area-inset-bottom)]");
  });
});

describe("Given a screen the user scrolled down before opening a recipe", () => {
  it("when they go back, then the browser can put them where they were", () => {
    // Restoring only works while the *document* is what scrolls. An inner
    // scrolling container measured as landing at 0 instead of where you left.
    expect(SHELL_CLASS).not.toContain("overflow-hidden");
    expect(CONTENT_CLASS).not.toContain("overflow-y-auto");
    // And nothing may reset the scroll by route, or it would defeat the restore.
    expect(read("src/components/layout/AppShell.tsx")).not.toContain("scrollTo");
  });
});

describe("Given the collections dropdown is open over the screen", () => {
  it("when the user taps a tab in the bottom bar, then the tap reaches the bar", () => {
    // The dropdown lays an invisible `fixed inset-0` sheet over everything to
    // catch the tap that closes it. Without an explicit z-index above it, that
    // sheet swallows the first tap on every tab.
    const backdrop = read("src/components/recipes/CollectionGrid.tsx").match(
      /className="fixed inset-0 z-(\d+)"/
    );
    expect(backdrop).not.toBeNull();
    const barZ = Number(BOTTOM_BAR_CLASS.match(/\bz-(\d+)\b/)?.[1]);
    const headerZ = Number(TOP_BAR_CLASS.match(/\bz-(\d+)\b/)?.[1]);
    expect(barZ).toBeGreaterThan(Number(backdrop![1]));
    expect(headerZ).toBeGreaterThan(Number(backdrop![1]));
  });
});

describe("Given the content area is a flex column", () => {
  it("when a page centres itself with mx-auto, then it still fills the width", () => {
    // Auto margins eat the free space in a flex container, so a page container
    // written `mx-auto max-w-xl` and nothing else shrinks to the width of its
    // own text: measured at 172px instead of 375px on a phone.
    const offenders = pageSources().flatMap(([path, source]) =>
      [...source.matchAll(/\bmx-auto\s+(?:w-full\s+)?max-w-xl\b/g)]
        .filter((m) => !m[0].includes("w-full"))
        .map(() => path)
    );
    expect(offenders).toEqual([]);
  });
});

describe("Given a recipe opened through a share link", () => {
  it("when the page renders, then no part of the app's own navigation shows", () => {
    expect(hidesAppChrome("/r/abc123")).toBe(true);
    expect(hidesAppChrome("/recipes/abc123")).toBe(false);
    expect(hidesAppChrome("/")).toBe(false);
  });
});

describe("Given every screen lives between the two bars", () => {
  it("when a page sets its own height, then it never asks for the whole viewport", () => {
    // The bars take their own space in the flow, so a page asking for 100vh
    // makes the screen taller than it needs to be and scrolls for nothing.
    const offenders = pageSources()
      .filter(([, source]) => /\bmin-h-screen\b|\bh-screen\b|100vh/.test(source))
      .map(([path]) => path);
    expect(offenders).toEqual([]);
  });
});
