import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { DECORATIVE_HOVER, TAP_TARGET_CLASS } from "../../src/lib/layout/touch";

// David tapped a card in "Recientes" and nothing happened — "a veces sí, a
// veces no". The card had no handler and its three actions were invisible
// without a mouse. See docs/HU-recientes-no-responde-al-tap.md.

const read = (path: string) => readFileSync(path, "utf8");

function componentFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return componentFiles(path);
    return path.endsWith(".tsx") ? [path] : [];
  });
}

describe("Given I am using the app on my phone, where there is no hover", () => {
  it("when something is on screen, then it is not revealed only by hovering", () => {
    const offenders: string[] = [];
    for (const file of componentFiles("src")) {
      const lines = read(file).split("\n");
      lines.forEach((line, i) => {
        if (!line.includes("opacity-0") || !line.includes("group-hover")) return;
        // Decoration may hide behind hover, a control may not. Saying so out
        // loud is the whole point: it forces the decision to be deliberate.
        const above = lines.slice(Math.max(0, i - 3), i).join("\n");
        if (!above.includes(DECORATIVE_HOVER)) offenders.push(`${file}:${i + 1}`);
      });
    }
    expect(offenders).toEqual([]);
  });
});

describe("Given the Recientes list on the Crear screen", () => {
  const draftCard = () => read("src/components/recipes/DraftCard.tsx");

  it("when I tap a card, then it opens the draft", () => {
    const source = draftCard();
    expect(source).toContain("onClick={() => onView(draft.recipeJson)}");
    // The title has to live inside that button, or the tap area is a sliver.
    const fromHandler = source.slice(source.indexOf("onView(draft.recipeJson)"));
    expect(fromHandler.slice(0, 700)).toContain("draft.recipeJson.title");
  });

  it("when I aim at an action, then the target is big enough to hit", () => {
    expect(TAP_TARGET_CLASS).toContain("h-11"); // 44px, Apple's minimum
    expect(TAP_TARGET_CLASS).toContain("w-11");
    expect(draftCard()).toContain("TAP_TARGET_CLASS");
    // p-1.5 around a 16px icon is the 28px target that started all this.
    expect(draftCard()).not.toContain("p-1.5");
  });
});

describe("Given the list of my saved recipes", () => {
  it("when I want to file one into a collection, then the control is visible", () => {
    const source = read("src/app/recipes/page.tsx");
    // Anchored on the handler, not the useState that declares the setter.
    const button = source.slice(source.indexOf("setBookmarkOpen(true)"));
    expect(button.slice(0, 400)).toContain("TAP_TARGET_CLASS");
  });
});
