import { describe, it, expect } from "vitest";
import { cityShareText, placeLine, type ShareablePlace, type ShareLabels } from "@/lib/restaurants/share-list";
import { VISITED, WANT_TO_GO } from "@/lib/restaurants/group";

const labels: ShareLabels = {
  heading: "Restaurantes en",
  headingNoCity: "Restaurantes",
  visited: "Visitado",
  wantToGo: "Quiero ir",
  dish: "pedir",
};

const place = (over: Partial<ShareablePlace> = {}): ShareablePlace => ({
  name: "Same Same", status: WANT_TO_GO, ...over,
});

describe("placeLine", () => {
  it("says the name, where it is and whether he went", () => {
    expect(placeLine(place({ address: "64 con 4" }), labels))
      .toBe("• Same Same — 64 con 4 — Quiero ir");
  });

  it("puts the score next to visited, where it means something", () => {
    expect(placeLine(place({ status: VISITED, rating: 9 }), labels))
      .toBe("• Same Same — Visitado 9/10");
  });

  it("does not write a score for a place he has not been to", () => {
    expect(placeLine(place({ status: WANT_TO_GO, rating: 9 }), labels))
      .toBe("• Same Same — Quiero ir");
  });

  it("adds what to order, which is the point of asking someone for their list", () => {
    const line = placeLine(place({ favoriteDish: "pad thai", cuisine: "tailandesa" }), labels);
    expect(line).toBe("• Same Same — tailandesa — Quiero ir — pedir: pad thai");
  });

  it("leaves out everything that is not known instead of writing empty dashes", () => {
    expect(placeLine(place(), labels)).toBe("• Same Same — Quiero ir");
  });

  it("falls back to the zone when there is no address, like the list does", () => {
    expect(placeLine(place({ zone: "El Poblado", city: "Medellín" }), labels))
      .toBe("• Same Same — El Poblado, Medellín — Quiero ir");
  });
});

describe("cityShareText", () => {
  it("heads the message with the city, so it can be pasted into a chat as is", () => {
    const text = cityShareText("Bogotá", [place({ address: "64 con 4" })], labels);
    expect(text).toBe("Restaurantes en Bogotá\n\n• Same Same — 64 con 4 — Quiero ir");
  });

  it("lists every place in the city, one per line", () => {
    const text = cityShareText("Bogotá", [place(), place({ name: "Carmen" })], labels);
    expect(text.split("\n").filter((l) => l.startsWith("•"))).toHaveLength(2);
  });

  it("does not write 'Restaurantes en' with nothing after it", () => {
    expect(cityShareText(null, [place()], labels)).toMatch(/^Restaurantes\n/);
    expect(cityShareText("  ", [place()], labels)).toMatch(/^Restaurantes\n/);
  });

  it("shares nothing at all when the city is empty", () => {
    expect(cityShareText("Bogotá", [], labels)).toBe("");
  });

  it("stays plain text: no links and no markdown to break in WhatsApp", () => {
    const text = cityShareText("Bogotá", [place({ favoriteDish: "pad thai" })], labels);
    expect(text).not.toMatch(/https?:\/\//);
    expect(text).not.toMatch(/[*_`[\]]/);
  });
});
