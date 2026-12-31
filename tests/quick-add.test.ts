import { describe, it, expect } from "vitest";
import { looksLikeASentence, fieldsForCreate, summaryOf } from "@/lib/restaurants/quick-add";
import type { ParsedNewRestaurant } from "@/types/schemas";

const parsed = (over: Partial<ParsedNewRestaurant> = {}): ParsedNewRestaurant => ({
  name: "Carmen", city: null, zone: null, cuisine: null, favoriteDish: null,
  priceRange: null, address: null, notes: null, status: null, rating: null,
  ...over,
});

describe("looksLikeASentence", () => {
  it("says no to a name, so adding one costs nothing", () => {
    expect(looksLikeASentence("Carmen")).toBe(false);
    expect(looksLikeASentence("La Causa")).toBe(false);
    expect(looksLikeASentence("  Mimo's  ")).toBe(false);
  });

  it("says yes as soon as there is a comma", () => {
    expect(looksLikeASentence("Carmen, en el Poblado")).toBe(true);
  });

  it("says yes to something longer than a name", () => {
    expect(looksLikeASentence("ese sushi que queda por la 10 en Chapinero")).toBe(true);
  });

  it("says no to nothing at all", () => {
    expect(looksLikeASentence("   ")).toBe(false);
  });
});

describe("fieldsForCreate", () => {
  it("when no name was heard, then there is nothing to create", () => {
    expect(fieldsForCreate(parsed({ name: null }))).toBeNull();
    expect(fieldsForCreate(parsed({ name: "   " }))).toBeNull();
  });

  it("keeps what was said, trimmed", () => {
    const place = fieldsForCreate(parsed({ name: " Carmen ", city: " Medellín ", zone: "El Poblado" }));
    expect(place).toMatchObject({ name: "Carmen", city: "Medellín", zone: "El Poblado" });
  });

  it("drops a rating the API would refuse instead of losing the whole place", () => {
    expect(fieldsForCreate(parsed({ rating: 42 }))?.rating).toBeNull();
    expect(fieldsForCreate(parsed({ rating: 8.5 }))?.rating).toBe(8.5);
  });

  it("drops a price range that is not one of the three", () => {
    expect(fieldsForCreate(parsed({ priceRange: "caro" }))?.priceRange).toBeNull();
    expect(fieldsForCreate(parsed({ priceRange: "$$" }))?.priceRange).toBe("$$");
  });

  it("understands a capitalised Visitado, which is how the model writes it", () => {
    expect(fieldsForCreate(parsed({ status: "Visitado" }))?.status).toBe("visitado");
    expect(fieldsForCreate(parsed({ status: " visitado " }))?.status).toBe("visitado");
  });

  it("leaves the status alone when the sentence did not say he had been", () => {
    expect(fieldsForCreate(parsed({ status: null }))?.status).toBeNull();
    expect(fieldsForCreate(parsed({ status: "pendiente" }))?.status).toBeNull();
  });

  it("turns empty strings into nothing rather than storing blanks", () => {
    const place = fieldsForCreate(parsed({ city: "  ", notes: "" }));
    expect(place?.city).toBeNull();
    expect(place?.notes).toBeNull();
  });
});

describe("summaryOf", () => {
  it("says the name alone when that is all there is", () => {
    expect(summaryOf({ name: "Carmen" })).toBe("Carmen");
  });

  it("says where it is and what it serves, so it can be recognised without opening it", () => {
    expect(summaryOf({ name: "Carmen", zone: "El Poblado", city: "Medellín", cuisine: "italiana" }))
      .toBe("Carmen · El Poblado, Medellín · italiana");
  });

  it("prefers the address over the zone, like the list does", () => {
    expect(summaryOf({ name: "Carmen", address: "Carrera 36 #10A-27", city: "Medellín" }))
      .toBe("Carmen · Carrera 36 #10A-27");
  });
});
