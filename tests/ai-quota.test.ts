import { describe, it, expect } from "vitest";
import {
  DEFAULT_MONTHLY_LIMIT,
  isOverQuota,
  monthlyLimit,
  remaining,
  startOfMonth,
} from "@/lib/ai/quota";

describe("monthlyLimit", () => {
  it("reads a configured number", () => {
    expect(monthlyLimit("120")).toBe(120);
    expect(monthlyLimit("1")).toBe(1);
  });

  it("falls back when nothing is configured", () => {
    expect(monthlyLimit(undefined)).toBe(DEFAULT_MONTHLY_LIMIT);
    expect(monthlyLimit(null)).toBe(DEFAULT_MONTHLY_LIMIT);
    expect(monthlyLimit("")).toBe(DEFAULT_MONTHLY_LIMIT);
    expect(monthlyLimit("   ")).toBe(DEFAULT_MONTHLY_LIMIT);
  });

  it("falls back on a value that would lock everyone out or let everyone through", () => {
    // A cap of 0 refuses the owner too; a negative or fractional one is a typo,
    // and silently turning a typo into "no limit" is how a bill gets a surprise.
    expect(monthlyLimit("0")).toBe(DEFAULT_MONTHLY_LIMIT);
    expect(monthlyLimit("-5")).toBe(DEFAULT_MONTHLY_LIMIT);
    expect(monthlyLimit("abc")).toBe(DEFAULT_MONTHLY_LIMIT);
    expect(monthlyLimit("12.5")).toBe(DEFAULT_MONTHLY_LIMIT);
    expect(monthlyLimit("Infinity")).toBe(DEFAULT_MONTHLY_LIMIT);
  });
});

describe("DEFAULT_MONTHLY_LIMIT", () => {
  it("is a real ceiling and not a number that only looks like one", () => {
    // The failure nobody would notice: a default of 1000000 reads like a cap,
    // passes every other test, and protects nothing. The bounds are wide on
    // purpose — this guards against a slipped zero, not against a judgement
    // call about the right number.
    expect(DEFAULT_MONTHLY_LIMIT).toBeGreaterThanOrEqual(30);
    expect(DEFAULT_MONTHLY_LIMIT).toBeLessThanOrEqual(1000);
    expect(Number.isInteger(DEFAULT_MONTHLY_LIMIT)).toBe(true);
  });
});

describe("startOfMonth", () => {
  it("is midnight on the first", () => {
    const d = startOfMonth(new Date(2026, 11, 24, 18, 42, 7));
    expect(d.getFullYear()).toBe(2026);
    expect(d.getMonth()).toBe(11);
    expect(d.getDate()).toBe(1);
    expect(d.getHours()).toBe(0);
    expect(d.getMinutes()).toBe(0);
  });

  it("does not drift on the first of the month", () => {
    const d = startOfMonth(new Date(2027, 0, 1, 0, 0, 0));
    expect(d.getMonth()).toBe(0);
    expect(d.getDate()).toBe(1);
  });

  it("handles January without falling into last year", () => {
    const d = startOfMonth(new Date(2027, 0, 15));
    expect(d.getFullYear()).toBe(2027);
    expect(d.getMonth()).toBe(0);
  });
});

describe("remaining", () => {
  it("counts down", () => {
    expect(remaining({ used: 0, limit: 60 })).toBe(60);
    expect(remaining({ used: 59, limit: 60 })).toBe(1);
    expect(remaining({ used: 60, limit: 60 })).toBe(0);
  });

  it("never goes negative, even if the limit was lowered after the fact", () => {
    expect(remaining({ used: 80, limit: 60 })).toBe(0);
  });
});

describe("isOverQuota", () => {
  it("allows exactly the limit and not one more", () => {
    expect(isOverQuota({ used: 58, limit: 60 })).toBe(false);
    expect(isOverQuota({ used: 59, limit: 60 })).toBe(false);
    expect(isOverQuota({ used: 60, limit: 60 })).toBe(true);
    expect(isOverQuota({ used: 61, limit: 60 })).toBe(true);
  });

  it("a fresh month is never over", () => {
    expect(isOverQuota({ used: 0, limit: 1 })).toBe(false);
  });
});
