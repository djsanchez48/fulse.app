import { describe, it, expect } from "vitest";
import {
  groupByCityAndZone, applyFilters, cuisinesIn, normaliseStatus,
  isValidRating, isValidPriceRange, VISITED, WANT_TO_GO, NO_CITY, NO_ZONE,
  type Restaurant,
} from "@/lib/restaurants/group";

function place(p: Partial<Restaurant> & { name: string }): Restaurant {
  return {
    id: p.name, name: p.name, city: p.city ?? null, zone: p.zone ?? null,
    cuisine: p.cuisine ?? null, status: p.status ?? WANT_TO_GO,
    rating: p.rating ?? null, priceRange: p.priceRange ?? null,
  };
}

describe("normaliseStatus", () => {
  it("keeps the two that mean something", () => {
    expect(normaliseStatus("visitado")).toBe(VISITED);
    expect(normaliseStatus("pendiente")).toBe(WANT_TO_GO);
  });

  it("treats anything else as somewhere you still want to go", () => {
    for (const raw of ["", "VISITADO", "cualquier cosa", null, undefined, 7, {}]) {
      expect(normaliseStatus(raw)).toBe(WANT_TO_GO);
    }
  });
});

describe("isValidRating", () => {
  it("accepts the range, decimals included", () => {
    for (const n of [1, 5, 8.5, 10]) expect(isValidRating(n)).toBe(true);
  });

  it("accepts nothing at all: a place you have not been to has no score", () => {
    expect(isValidRating(null)).toBe(true);
    expect(isValidRating(undefined)).toBe(true);
  });

  it("rejects what is outside it, and what is not a number", () => {
    for (const n of [0, 0.9, 10.1, 11, -5, NaN, Infinity, "8", {}, []]) {
      expect(isValidRating(n)).toBe(false);
    }
  });
});

describe("isValidPriceRange", () => {
  it("accepts the three and the absence", () => {
    for (const p of ["$", "$$", "$$$", null, undefined, ""]) expect(isValidPriceRange(p)).toBe(true);
  });

  it("rejects anything invented", () => {
    for (const p of ["$$$$", "caro", "€", 2]) expect(isValidPriceRange(p)).toBe(false);
  });
});

describe("groupByCityAndZone", () => {
  it("puts the city with the most places first, whatever order they arrive in", () => {
    const groups = groupByCityAndZone([
      place({ name: "A", city: "Bogotá" }),
      place({ name: "B", city: "Medellín" }),
      place({ name: "C", city: "Medellín" }),
    ]);
    expect(groups.map((g) => g.city)).toEqual(["Medellín", "Bogotá"]);
    expect(groups[0].total).toBe(2);
  });

  it("breaks a tie between cities alphabetically rather than at random", () => {
    const groups = groupByCityAndZone([
      place({ name: "A", city: "Medellín" }),
      place({ name: "B", city: "Bogotá" }),
    ]);
    expect(groups.map((g) => g.city)).toEqual(["Bogotá", "Medellín"]);
  });

  it("inside a zone, puts the places you have been to before the ones you want to try", () => {
    const groups = groupByCityAndZone([
      place({ name: "Pendiente", city: "M", zone: "Z" }),
      place({ name: "Visitado", city: "M", zone: "Z", status: VISITED, rating: 7 }),
    ]);
    expect(groups[0].zones[0].restaurants.map((r) => r.name)).toEqual(["Visitado", "Pendiente"]);
  });

  it("orders the visited ones by score, best first", () => {
    const groups = groupByCityAndZone([
      place({ name: "Bueno", city: "M", zone: "Z", status: VISITED, rating: 7.5 }),
      place({ name: "Buenísimo", city: "M", zone: "Z", status: VISITED, rating: 9 }),
      place({ name: "Sin nota", city: "M", zone: "Z", status: VISITED }),
    ]);
    expect(groups[0].zones[0].restaurants.map((r) => r.name)).toEqual(["Buenísimo", "Bueno", "Sin nota"]);
  });

  it("a visited place with no score still beats one you have not been to", () => {
    const groups = groupByCityAndZone([
      place({ name: "Pendiente", city: "M", zone: "Z" }),
      place({ name: "Visitado sin nota", city: "M", zone: "Z", status: VISITED }),
    ]);
    expect(groups[0].zones[0].restaurants[0].name).toBe("Visitado sin nota");
  });

  it("does not lose a place that has no city: quick add only asks for a name", () => {
    const groups = groupByCityAndZone([place({ name: "Suelto" })]);
    expect(groups).toHaveLength(1);
    expect(groups[0].city).toBe(NO_CITY);
    expect(groups[0].zones[0].zone).toBe(NO_ZONE);
    expect(groups[0].zones[0].restaurants[0].name).toBe("Suelto");
  });

  it("sends the places with no city to the end even when there are more of them", () => {
    const groups = groupByCityAndZone([
      place({ name: "A" }), place({ name: "B" }), place({ name: "C" }),
      place({ name: "D", city: "Medellín" }),
    ]);
    expect(groups.map((g) => g.city)).toEqual(["Medellín", NO_CITY]);
  });

  it("sends the zone-less bucket to the end of its city", () => {
    const groups = groupByCityAndZone([
      place({ name: "A", city: "M" }),
      place({ name: "B", city: "M", zone: "Laureles" }),
      place({ name: "C", city: "M", zone: "El Poblado" }),
    ]);
    expect(groups[0].zones.map((z) => z.zone)).toEqual(["El Poblado", "Laureles", NO_ZONE]);
  });

  it("treats blank spaces as absence, not as a city of their own", () => {
    const groups = groupByCityAndZone([
      place({ name: "A", city: "  ", zone: "  " }),
      place({ name: "B", city: null }),
    ]);
    expect(groups).toHaveLength(1);
    expect(groups[0].total).toBe(2);
  });

  it("gives an empty list back without blowing up", () => {
    expect(groupByCityAndZone([])).toEqual([]);
  });
});

describe("applyFilters", () => {
  const list = [
    place({ name: "Carmen", city: "Medellín", cuisine: "italiana", status: VISITED, rating: 9 }),
    place({ name: "Osaka", city: "Bogotá", cuisine: "sushi", status: WANT_TO_GO }),
    place({ name: "El Carnal", city: "Medellín", cuisine: "parrilla", status: VISITED, rating: 7 }),
  ];

  it("with nothing asked, gives everything back", () => {
    expect(applyFilters(list, {})).toHaveLength(3);
  });

  it("filters by status", () => {
    expect(applyFilters(list, { status: VISITED }).map((r) => r.name)).toEqual(["Carmen", "El Carnal"]);
  });

  it("filters by cuisine", () => {
    expect(applyFilters(list, { cuisine: "sushi" }).map((r) => r.name)).toEqual(["Osaka"]);
  });

  it("searches by name without caring about case", () => {
    expect(applyFilters(list, { search: "carm" }).map((r) => r.name)).toEqual(["Carmen"]);
    expect(applyFilters(list, { search: "CARNAL" }).map((r) => r.name)).toEqual(["El Carnal"]);
  });

  it("stacks the filters instead of picking one", () => {
    expect(applyFilters(list, { status: VISITED, cuisine: "parrilla" }).map((r) => r.name)).toEqual(["El Carnal"]);
  });

  it("ignores a search of only spaces", () => {
    expect(applyFilters(list, { search: "   " })).toHaveLength(3);
  });
});

describe("cuisinesIn", () => {
  it("lists each one once, in order, ignoring the empty ones", () => {
    expect(cuisinesIn([
      place({ name: "A", cuisine: "sushi" }),
      place({ name: "B", cuisine: "italiana" }),
      place({ name: "C", cuisine: "sushi" }),
      place({ name: "D", cuisine: "  " }),
      place({ name: "E" }),
    ])).toEqual(["italiana", "sushi"]);
  });
});
