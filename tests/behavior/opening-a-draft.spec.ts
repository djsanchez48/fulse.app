import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { SCROLL_ANCHOR_CLASS, scrollBehaviorFor } from "../../src/lib/layout/app-shell";

// "La receta siempre carga arriba y debería tener scroll entonces automático
// ahí." The recipe renders above the list you tapped from, so from where David
// was standing nothing had happened. See docs/HU-scroll-al-abrir-un-borrador.md.

const page = () => readFileSync("src/app/page.tsx", "utf8");

describe("Given I tap a draft in the Recientes list", () => {
  it("when it opens, then the screen moves to the recipe", () => {
    const source = page();
    expect(source).toContain("setDraftOpened((n) => n + 1)");
    // The move has to come from an effect: in the handler the recipe is not in
    // the DOM yet, because setRecipe is what renders it.
    const effect = source.slice(source.indexOf("if (draftOpened === 0) return;"));
    expect(effect.slice(0, 400)).toContain("scrollIntoView");
    expect(effect).toMatch(/\}, \[draftOpened\]\)/);
  });

  it("when the screen lands, then the sticky header is not covering the recipe", () => {
    const reserved = Number(SCROLL_ANCHOR_CLASS.match(/scroll-mt-(\d+)/)![1]) * 4;
    const header = readFileSync("src/components/layout/navbar.tsx", "utf8");
    const headerHeight = Number(header.match(/h-(\d+) max-w-xl/)![1]) * 4;
    expect(reserved).toBeGreaterThan(headerHeight);
    expect(page()).toContain("SCROLL_ANCHOR_CLASS");
  });

  it("when I asked the system for less motion, then the screen jumps instead of animating", () => {
    expect(scrollBehaviorFor(true)).toBe("auto");
    expect(scrollBehaviorFor(false)).toBe("smooth");
    // Not enough that the page mentions the media query: the behaviour it
    // passes to scrollIntoView has to be the one this function decides.
    const effect = page().slice(page().indexOf("if (draftOpened === 0) return;"));
    expect(effect.slice(0, 400)).toContain("prefers-reduced-motion");
    expect(effect.slice(0, 400)).toMatch(/behavior: scrollBehaviorFor\(/);
  });
});
