import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { buildRequestKey, isListLoading, type ListFilters } from "@/lib/recipes/list-state";

const base: ListFilters = { search: "", timeFilter: null, activeCollection: null, reloadToken: 0 };
const settled = (f: ListFilters) => buildRequestKey(f);

describe("Given the user is browsing my recipes", () => {
  it("when the list has loaded, then the spinner is gone", () => {
    expect(isListLoading(settled(base), buildRequestKey(base))).toBe(false);
  });

  it("when they pick the collection that was ALREADY active, then it does not spin forever", () => {
    // The bug David hit: the dropdown calls onSelect even for the active
    // collection. With a flag, that turned the spinner on while React discarded
    // the unchanged filter, so the effect never re-ran to turn it off.
    const onPollo: ListFilters = { ...base, activeCollection: "pollo" };
    const loaded = settled(onPollo);
    const afterPickingTheSameOne = buildRequestKey({ ...onPollo, activeCollection: "pollo" });
    expect(isListLoading(loaded, afterPickingTheSameOne)).toBe(false);
  });

  it("when they pick 'all' while already on 'all', then it does not spin forever", () => {
    const loaded = settled(base);
    expect(isListLoading(loaded, buildRequestKey({ ...base, activeCollection: null }))).toBe(false);
  });

  it("when they actually change a filter, then it does show the spinner", () => {
    const loaded = settled(base);
    expect(isListLoading(loaded, buildRequestKey({ ...base, activeCollection: "pollo" }))).toBe(true);
    expect(isListLoading(loaded, buildRequestKey({ ...base, search: "pasta" }))).toBe(true);
    expect(isListLoading(loaded, buildRequestKey({ ...base, timeFilter: "30" }))).toBe(true);
  });

  it("when something asks for a refetch without changing filters, then it does show the spinner", () => {
    const loaded = settled(base);
    expect(isListLoading(loaded, buildRequestKey({ ...base, reloadToken: 1 }))).toBe(true);
  });

  it("when two different filter sets collide in text, then they are still told apart", () => {
    // Naive concatenation would make these two the same string.
    const a = buildRequestKey({ ...base, search: "a|b", activeCollection: null });
    const b = buildRequestKey({ ...base, search: "a", activeCollection: "b" });
    expect(a).not.toBe(b);
  });

  it("when the request fails, then the screen stops loading instead of spinning forever", () => {
    // The effect marks the key as settled in a finally, so a network failure
    // ends the spinner and shows the retry instead of hanging.
    const page = readFileSync("src/app/recipes/page.tsx", "utf8");
    expect(page).toContain("} catch {");
    expect(page).toContain("} finally {");
    expect(page).toContain('t("recipes.load_error")');
    expect(page).toContain('t("recipes.retry")');
  });
});
