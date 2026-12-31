import { describe, it, expect } from "vitest";
import { addressToDigits } from "@/lib/restaurants/address";

describe("addressToDigits", () => {
  it("writes what David dictated the way an address is written here", () => {
    // The line his list showed, word for word, after the first dictation.
    expect(addressToDigits("sesenta y cuatro con cuarta")).toBe("64 con 4");
  });

  it("handles the shapes a Colombian address is said in", () => {
    expect(addressToDigits("calle setenta y dos con carrera once")).toBe("calle 72 con carrera 11");
    expect(addressToDigits("carrera cuarenta número diez a veintidós"))
      .toBe("carrera 40 número 10 a 22");
    expect(addressToDigits("avenida diecinueve con ciento veinte")).toBe("avenida 19 con 120");
  });

  it("keeps two numbers apart instead of adding them up", () => {
    expect(addressToDigits("cuatro con cuarta")).toBe("4 con 4");
    expect(addressToDigits("diez con quince")).toBe("10 con 15");
  });

  it("reads a hundred and its remainder as one number", () => {
    expect(addressToDigits("ciento cuarenta y dos")).toBe("142");
    expect(addressToDigits("cien")).toBe("100");
    expect(addressToDigits("doscientos trece")).toBe("213");
  });

  it("does not need the accents people drop when they type", () => {
    expect(addressToDigits("dieciseis con septima")).toBe("16 con 7");
    expect(addressToDigits("dieciséis con séptima")).toBe("16 con 7");
  });

  it("leaves a street that is named rather than numbered alone", () => {
    // "Primero de Mayo" is what the street is called, not where it is.
    expect(addressToDigits("avenida primero de mayo")).toBe("avenida primero de mayo");
    expect(addressToDigits("a una cuadra del parque")).toBe("a una cuadra del parque");
  });

  it("leaves digits that are already digits exactly as they are", () => {
    expect(addressToDigits("Calle 64 #4-21")).toBe("Calle 64 #4-21");
    expect(addressToDigits("Cra 11 No. 93-45")).toBe("Cra 11 No. 93-45");
  });

  it("keeps the punctuation and the capitals around the numbers", () => {
    expect(addressToDigits("Calle sesenta y cuatro, local dos")).toBe("Calle 64, local 2");
  });

  it("answers nothing when there is nothing", () => {
    expect(addressToDigits(null)).toBeNull();
    expect(addressToDigits("   ")).toBeNull();
    expect(addressToDigits(undefined)).toBeNull();
  });
});
