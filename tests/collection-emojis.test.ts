import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";

function pickerEmojis(): string[] {
  const src = readFileSync("src/components/recipes/CollectionManager.tsx", "utf8");
  const m = src.match(/const EMOJIS = \[([^\]]+)\]/);
  if (!m) throw new Error("EMOJIS list not found in CollectionManager");
  return m[1].split(",").map((s) => s.trim().replace(/^"|"$/g, ""));
}

describe("collection emoji picker", () => {
  it("has no duplicates, which would collide as React keys", () => {
    // The buttons are rendered with key={e}, so the same emoji twice is a bug.
    const emojis = pickerEmojis();
    expect(new Set(emojis).size).toBe(emojis.length);
  });

  it("covers chicken, which a collection actually needed", () => {
    expect(pickerEmojis()).toContain("🍗");
  });
});
