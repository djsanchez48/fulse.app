import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";

// These assertions read the page source. The rules live inside a component and
// there is no pure function to extract them from without inventing one: both are
// about *where* a control is rendered and *what* a request body leaves out.
const PAGE = "src/app/recipes/[id]/page.tsx";
const source = () => readFileSync(PAGE, "utf8");

// The editing branch returns early, so anything rendered after it is unreachable
// while editing. That early return is what hid the collection control.
function editingBranch(src: string): string {
  const start = src.indexOf("if (editing) {");
  expect(start).toBeGreaterThan(-1);
  const end = src.indexOf("\n  }", start);
  return src.slice(start, end);
}

describe("Given a recipe open for editing", () => {
  it("when the user looks for its collection, then the screen offers a way to change it", () => {
    const branch = editingBranch(source());
    expect(branch).toContain('t("detail.change_collections")');
    expect(branch).toContain("setSheetOpen(true)");
  });

  it("when the user taps it, then the sheet can actually open on this screen", () => {
    // The sheet used to be rendered only after the early return, so the button
    // would have set the flag and nothing would have appeared.
    expect(editingBranch(source())).toContain("<CollectionSheet");
  });

  it("when the user saves the edits, then the collections are left alone", () => {
    // The PATCH route deletes and recreates RecipeCollection whenever
    // collectionIds is present. Sending it from here — even as [] — would empty
    // the recipe's collections on every save.
    const src = source();
    const start = src.indexOf("async function handleEditSave");
    const body = src.slice(start, src.indexOf("if (!res.ok)", start));
    expect(body).not.toContain("collectionIds");
  });
});
