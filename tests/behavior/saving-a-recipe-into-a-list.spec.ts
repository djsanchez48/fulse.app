import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import {
  OVERLAY_CLASS,
  SHEET_PADDING_CLASS,
  TOP_BAR_CLASS,
  BOTTOM_BAR_CLASS,
  zIndexOf,
} from "@/lib/layout/app-shell";

// David generated a recipe on his iPhone, opened "Guardar en...", ticked a
// list — and could not save it. No error appeared, because nothing had failed:
// the sheet and the bars were both z-50, and on a tie the element later in the
// DOM wins. The bars are rendered after <main>, so the navigation was painted
// over the sheet's own "Guardar" button. He never saw it.

function filesUnder(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) {
      if (entry !== "generated") filesUnder(full, out);
    } else if (full.endsWith(".tsx")) {
      out.push(full);
    }
  }
  return out;
}

describe("Given a sheet that covers the whole screen", () => {
  it("when it is laid over the app, then it outranks both bars", () => {
    const overlay = zIndexOf(OVERLAY_CLASS);
    const top = zIndexOf(TOP_BAR_CLASS);
    const bottom = zIndexOf(BOTTOM_BAR_CLASS);
    expect(overlay).not.toBeNull();
    expect(top).not.toBeNull();
    expect(bottom).not.toBeNull();
    // Strictly greater: a tie is exactly the bug, not a near miss.
    expect(overlay!).toBeGreaterThan(top!);
    expect(overlay!).toBeGreaterThan(bottom!);
  });

  it("when it reaches the bottom of an iPhone, then it clears the home indicator", () => {
    expect(SHEET_PADDING_CLASS).toContain("env(safe-area-inset-bottom)");
  });
});

describe("Given somebody adds another full-screen sheet later", () => {
  it("when it does not use the shared class, then this test says so", () => {
    const offenders: string[] = [];
    for (const file of filesUnder("src")) {
      const text = readFileSync(file, "utf8");
      for (const line of text.split("\n")) {
        if (!line.includes("fixed inset-0")) continue;
        // The dropdown's tap-catcher belongs *under* the bars on purpose: it
        // only exists to swallow the tap that closes the menu.
        if (file.endsWith("CollectionGrid.tsx")) continue;
        const z = zIndexOf(line);
        if (z === null || z <= zIndexOf(BOTTOM_BAR_CLASS)!) {
          offenders.push(`${file}: ${line.trim().slice(0, 70)}`);
        }
      }
    }
    expect(offenders).toEqual([]);
  });
});

describe("Given the sheet for saving a recipe into a list", () => {
  const sheet = readFileSync("src/components/recipes/CollectionSheet.tsx", "utf8");

  it("when it is open, then it still offers a way to save", () => {
    expect(sheet).toContain('t("sheet.save")');
    expect(sheet).toContain('t("sheet.no_list")');
  });

  it("when it is laid out, then it uses the shared overlay instead of its own z-index", () => {
    expect(sheet).toContain("OVERLAY_CLASS");
    expect(sheet).not.toMatch(/fixed inset-0 z-\d/);
  });
});
