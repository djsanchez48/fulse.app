import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import {
  BOTTOM_BAR_CLASS,
  SCROLL_AREA_CLASS,
  SHELL_CLASS,
  TOP_BAR_CLASS,
  hidesAppChrome,
} from "../../src/lib/layout/app-shell";

// David saw the bottom bar painted in the middle of a recipe, on the app
// installed on his iPhone, and it stayed there while he scrolled. The fix was
// to stop the bar from being a positioned element at all, so these specs guard
// the shape of the layout, not a function. See docs/HU-barra-navegacion-ios.md.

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
  it("when the content scrolls, then the bottom bar is not a positioned element", () => {
    expect(BOTTOM_BAR_CLASS).not.toMatch(/\b(fixed|absolute|sticky)\b/);
    expect(read("src/components/layout/navbar.tsx")).not.toMatch(/\bfixed\b/);
  });

  it("when the document cannot scroll, then the content area is what scrolls", () => {
    expect(SHELL_CLASS).toContain("overflow-hidden");
    expect(SHELL_CLASS).toContain("h-dvh");
    expect(SCROLL_AREA_CLASS).toContain("overflow-y-auto");
  });

  it("when the bar sits at the bottom, then it clears the home indicator", () => {
    expect(BOTTOM_BAR_CLASS).toContain("pb-[env(safe-area-inset-bottom)]");
  });
});

describe("Given the collections dropdown is open over the screen", () => {
  it("when the user taps a tab in the bottom bar, then the tap reaches the bar", () => {
    // The dropdown lays an invisible `fixed inset-0` sheet over everything to
    // catch the tap that closes it. A positioned element beats a static one
    // whatever the DOM order, so without an explicit z-index on the bars that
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

describe("Given a screen the user already scrolled down", () => {
  it("when they open another screen, then it starts at the top", () => {
    // The browser restores the *document's* scroll, and the document no longer
    // scrolls. Without this the new screen inherited the previous offset.
    const shell = read("src/components/layout/AppShell.tsx");
    const effect = shell.slice(shell.indexOf("useEffect("));
    expect(effect).toContain("scrollTo(0, 0)");
    expect(effect).toMatch(/\}, \[pathname\]\)/);
  });
});

describe("Given a recipe opened through a share link", () => {
  it("when the page renders, then no part of the app's own navigation shows", () => {
    expect(hidesAppChrome("/r/abc123")).toBe(true);
    expect(hidesAppChrome("/recipes/abc123")).toBe(false);
    expect(hidesAppChrome("/")).toBe(false);
  });
});

describe("Given every screen lives inside the shell", () => {
  it("when a page sets its own height, then it never asks for the whole viewport", () => {
    // Inside the shell, 100vh is taller than the space left by the two bars, so
    // a page asking for it overflows and pushes its own content out of view.
    const offenders = pageSources()
      .filter(([, source]) => /\bmin-h-screen\b|\bh-screen\b|100vh/.test(source))
      .map(([path]) => path);
    expect(offenders).toEqual([]);
  });
});
