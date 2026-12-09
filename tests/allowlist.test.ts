import { describe, it, expect } from "vitest";
import { isAllowedEmail, normalizeEmail } from "@/lib/allowlist";

const DUENO = "djsanchez48.DS@gmail.com";

describe("normalizeEmail", () => {
  it("lowercases the address", () => {
    expect(normalizeEmail("David.DS@Gmail.com")).toBe("davidds@gmail.com");
  });

  it("ignores dots on Gmail (same mailbox)", () => {
    expect(normalizeEmail("d.j.sanchez@gmail.com")).toBe("djsanchez@gmail.com");
  });

  it("ignores the +label suffix", () => {
    expect(normalizeEmail("dj+fulse@gmail.com")).toBe("dj@gmail.com");
  });

  it("treats googlemail.com as gmail.com", () => {
    expect(normalizeEmail("dj@googlemail.com")).toBe("dj@gmail.com");
  });

  it("does NOT strip dots outside Gmail, where they do distinguish accounts", () => {
    expect(normalizeEmail("david.sanchez@alegra.com")).toBe("david.sanchez@alegra.com");
  });
});

describe("isAllowedEmail — lets the owner in", () => {
  it("accepts the exact address", () => {
    expect(isAllowedEmail(DUENO, DUENO)).toBe(true);
  });

  it("accepts it the way Google returns it: lowercased and dotless", () => {
    expect(isAllowedEmail("djsanchez48ds@gmail.com", DUENO)).toBe(true);
    expect(isAllowedEmail("djsanchez48.ds@gmail.com", DUENO)).toBe(true);
    expect(isAllowedEmail("DJSANCHEZ48.DS@GMAIL.COM", DUENO)).toBe(true);
  });

  it("supports several comma-separated addresses", () => {
    expect(isAllowedEmail("otro@gmail.com", `${DUENO}, otro@gmail.com`)).toBe(true);
  });
});

describe("isAllowedEmail — blocks everyone else", () => {
  it("rejects any other Google account", () => {
    for (const intruso of ["random@gmail.com", "djsanchez49.ds@gmail.com", "djsanchez48ds@hotmail.com"]) {
      expect(isAllowedEmail(intruso, DUENO), intruso).toBe(false);
    }
  });

  it("is not fooled by a look-alike domain", () => {
    expect(isAllowedEmail("djsanchez48ds@gmail.com.attacker.io", DUENO)).toBe(false);
    expect(isAllowedEmail("djsanchez48ds@notgmail.com", DUENO)).toBe(false);
  });

  it("denies by default when no allowlist is configured", () => {
    expect(isAllowedEmail(DUENO, undefined)).toBe(false);
    expect(isAllowedEmail(DUENO, "")).toBe(false);
    expect(isAllowedEmail(DUENO, "   ")).toBe(false);
    expect(isAllowedEmail(DUENO, " , , ")).toBe(false);
  });

  it("rejects when Google returns no address", () => {
    expect(isAllowedEmail(null, DUENO)).toBe(false);
    expect(isAllowedEmail(undefined, DUENO)).toBe(false);
    expect(isAllowedEmail("", DUENO)).toBe(false);
  });
});
