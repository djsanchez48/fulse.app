import { describe, it, expect } from "vitest";
import { zIndexOf } from "@/lib/layout/app-shell";

describe("zIndexOf", () => {
  it("reads a bracket value", () => {
    expect(zIndexOf("fixed inset-0 z-[60] flex")).toBe(60);
  });

  it("reads a plain tailwind step", () => {
    expect(zIndexOf("sticky bottom-0 z-50 border-t")).toBe(50);
  });

  it("returns null when no z-index is asked for", () => {
    expect(zIndexOf("flex flex-col gap-2")).toBeNull();
  });

  it("does not mistake another class that merely contains a z", () => {
    expect(zIndexOf("z-auto gap-2")).toBeNull();
    expect(zIndexOf("size-10 gap-2")).toBeNull();
  });

  it("prefers the bracket form when both appear", () => {
    expect(zIndexOf("z-10 z-[60]")).toBe(60);
  });
});
