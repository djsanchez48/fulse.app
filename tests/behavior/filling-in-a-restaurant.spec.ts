import { describe, it, expect, vi, beforeEach } from "vitest";

/**
 * David used the restaurants list the day it shipped and came back with three
 * things, in his words:
 *
 *   "me gustaría que esté el nombre, el quiero ir o visitado, pero que también
 *    tuviese la dirección en ese chip […] es algo que me va a permitir a mí
 *    realmente saber dónde es"
 *
 *   "parece muy como no tan chévere tener que poner toda la información después
 *    de agregarlo, como la ciudad, la zona, el tipo de cocina, que pedir, el
 *    link de los mapas"
 *
 * — plus a screenshot of the navigation bar painted across the middle of the
 * restaurant form, with "Guardar" stranded below it.
 *
 * This file is those three, described the way he lived them. See
 * docs/HU-restaurantes.md, "Fase 1.5".
 */

const db = vi.hoisted(() => {
  const model = () => ({
    findMany: vi.fn(), findUnique: vi.fn(), findFirst: vi.fn(), create: vi.fn(),
    update: vi.fn(), delete: vi.fn(), deleteMany: vi.fn(), count: vi.fn(),
  });
  return { restaurant: model(), aiGeneration: model() };
});

const ai = vi.hoisted(() => ({ parseRestaurant: vi.fn() }));
const auth = vi.hoisted(() => ({ currentUser: vi.fn() }));

vi.mock("@/lib/prisma", () => ({ prisma: db }));
vi.mock("@/lib/ai/restaurant-parser", () => ({
  parseRestaurant: ai.parseRestaurant,
  MAX_CAPTURE_LENGTH: 2000,
}));
vi.mock("@/lib/auth/current-user", () => ({
  currentUser: auth.currentUser,
  unauthorized: () =>
    new Response(JSON.stringify({ error: "api_error.unauthorized" }), {
      status: 401,
      headers: { "content-type": "application/json" },
    }),
}));

import { POST } from "@/app/api/ai/parse-restaurant/route";
import { applyCapture } from "@/lib/restaurants/capture";
import { mapsLinkFor, whereLine } from "@/lib/restaurants/maps";
import { CONTENT_CLASS, BOTTOM_BAR_CLASS } from "@/lib/layout/app-shell";
import { VISITED, WANT_TO_GO } from "@/lib/restaurants/group";
import { translations } from "../../src/lib/i18n";

const ME = "u_david";
const post = (body: unknown) =>
  new Request("http://localhost/api/ai/parse-restaurant", {
    method: "POST",
    body: JSON.stringify(body),
    headers: { "content-type": "application/json" },
  }) as never;

/** The form of a place just added by name, which is how every place starts. */
const blankForm = () => ({
  city: null, zone: null, cuisine: null, favoriteDish: null,
  priceRange: null, address: null, notes: null,
  status: WANT_TO_GO, rating: null as number | null,
});

beforeEach(() => {
  vi.clearAllMocks();
  auth.currentUser.mockResolvedValue({ id: ME });
  db.aiGeneration.count.mockResolvedValue(0);
});

describe("Given David dictating one sentence about a place instead of filling nine boxes", () => {
  it("when he says where it is and what to order, then the fields come back filled and nothing is saved yet", async () => {
    ai.parseRestaurant.mockResolvedValue({
      city: "Medellín", zone: "El Poblado", cuisine: "pizza",
      favoriteDish: "la de burrata", priceRange: "$$",
      address: null, notes: null, status: null, rating: null,
    });

    const res = await POST(post({ name: "Mimo's", text: "en el Poblado, Medellín, pizza, pedir la de burrata, como $$" }));

    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ city: "Medellín", favoriteDish: "la de burrata" });
    // The promise of the screen: it fills the form, it does not write the row.
    expect(db.restaurant.update).not.toHaveBeenCalled();
    expect(db.restaurant.create).not.toHaveBeenCalled();
  });

  it("when he presses the button with an empty box, then he is told so and no paid call is made", async () => {
    const res = await POST(post({ name: "Mimo's", text: "   " }));

    expect(res.status).toBe(400);
    expect((await res.json()).error).toBe("api_error.capture_text_required");
    expect(ai.parseRestaurant).not.toHaveBeenCalled();
  });

  it("when the place has no name yet, then it refuses rather than let the model invent one", async () => {
    const res = await POST(post({ name: "  ", text: "pizza en el Poblado" }));

    expect(res.status).toBe(400);
    expect((await res.json()).error).toBe("api_error.name_required");
    expect(ai.parseRestaurant).not.toHaveBeenCalled();
  });

  it("when something pastes an essay into the box, then it is refused before it is paid for", async () => {
    const res = await POST(post({ name: "Mimo's", text: "a".repeat(2001) }));

    expect(res.status).toBe(400);
    expect((await res.json()).error).toBe("api_error.text_too_long");
    expect(ai.parseRestaurant).not.toHaveBeenCalled();
  });

  it("when his month's allowance is spent, then the button costs nothing", async () => {
    db.aiGeneration.count.mockResolvedValue(99999);

    const res = await POST(post({ name: "Mimo's", text: "pizza en el Poblado" }));

    expect(res.status).toBe(429);
    expect((await res.json()).error).toBe("api_error.monthly_limit_reached");
    expect(ai.parseRestaurant).not.toHaveBeenCalled();
  });

  it("when nobody is signed in, then it answers 401 and never reaches the model", async () => {
    auth.currentUser.mockResolvedValue(null);

    const res = await POST(post({ name: "Mimo's", text: "pizza" }));

    expect(res.status).toBe(401);
    expect(ai.parseRestaurant).not.toHaveBeenCalled();
  });

  it("when the model answers with nonsense, then he gets a sentence he can act on, not a crash", async () => {
    ai.parseRestaurant.mockRejectedValue(new Error("boom"));

    const res = await POST(post({ name: "Mimo's", text: "pizza" }));

    expect(res.status).toBe(500);
    const key = (await res.json()).error;
    expect(key).toBe("api_error.capture_parse_failed");
    expect(translations.es[key as keyof typeof translations.es]).toBeTruthy();
    expect(translations.en[key as keyof typeof translations.en]).toBeTruthy();
  });
});

describe("Given a place whose fields David already filled in by hand", () => {
  it("when the dictation disagrees with what he wrote, then what he wrote stays and he is told what was left alone", () => {
    const form = { ...blankForm(), city: "Medellín", cuisine: "pizza" };

    const { next, ignored } = applyCapture(form, {
      city: "Bogotá", cuisine: "sushi", zone: "El Poblado",
    });

    expect(next.city).toBe("Medellín");
    expect(next.cuisine).toBe("pizza");
    expect(next.zone).toBe("El Poblado");
    expect(ignored).toEqual(["city", "cuisine"]);
  });

  it("when the dictation only repeats what is already there, then nothing is reported as a conflict", () => {
    const form = { ...blankForm(), city: "Medellín" };

    expect(applyCapture(form, { city: "  Medellín  " }).ignored).toEqual([]);
  });

  it("when it comes back with a price that is not a price, then that field is dropped instead of shown", () => {
    const { next, filled } = applyCapture(blankForm(), { priceRange: "caro" });

    expect(next.priceRange).toBeNull();
    expect(filled).not.toContain("priceRange");
  });

  it("when it comes back with a score outside 1-10, then it never reaches the form", () => {
    expect(applyCapture(blankForm(), { rating: 42 }).next.rating).toBeNull();
    expect(applyCapture(blankForm(), { rating: 8.5 }).next.rating).toBe(8.5);
  });

  it("when he says he already went, then the toggle moves to visitado", () => {
    expect(applyCapture(blankForm(), { status: "Visitado" }).next.status).toBe(VISITED);
  });

  it("when the dictation says nothing about having gone, then a place already marked visitado stays visitado", () => {
    const form = { ...blankForm(), status: VISITED };

    expect(applyCapture(form, { status: "pendiente" }).next.status).toBe(VISITED);
    expect(applyCapture(form, { status: null }).next.status).toBe(VISITED);
  });

  it("when nothing in the sentence was usable, then the form comes back untouched", () => {
    const form = blankForm();
    const { next, filled, ignored } = applyCapture(form, {});

    expect(next).toEqual(form);
    expect(filled).toEqual([]);
    expect(ignored).toEqual([]);
  });

  it("when it fills a field, then the form it was given is not the one it changed", () => {
    const form = blankForm();
    applyCapture(form, { city: "Medellín" });

    expect(form.city).toBeNull();
  });
});

describe("Given David opening the list to decide where to go out", () => {
  it("when a place has an address, then that is the line he sees", () => {
    expect(whereLine({ name: "Mimo's", address: "Cra 35 #8A-3", zone: "El Poblado", city: "Medellín" }))
      .toBe("Cra 35 #8A-3");
  });

  it("when it has no address, then the zone and the city say where it is", () => {
    expect(whereLine({ name: "Mimo's", address: null, zone: "El Poblado", city: "Medellín" }))
      .toBe("El Poblado, Medellín");
    expect(whereLine({ name: "Mimo's", address: "   ", zone: null, city: "Medellín" })).toBe("Medellín");
  });

  it("when nothing is known about where it is, then there is no empty line pretending otherwise", () => {
    expect(whereLine({ name: "Mimo's", address: null, zone: null, city: null })).toBeNull();
    expect(whereLine({ name: "Mimo's", address: " ", zone: " ", city: " " })).toBeNull();
  });
});

describe("Given David wanting to open a place on the map without pasting a link", () => {
  it("when it has an address, then the button points at a map search — no key, no service", () => {
    const link = mapsLinkFor({ name: "Mimo's", address: "Cra 35 #8A-3", city: "Medellín" });

    expect(link).toContain("https://www.google.com/maps/search/?api=1&query=");
    expect(decodeURIComponent(link!)).toBe(
      "https://www.google.com/maps/search/?api=1&query=Mimo's, Cra 35 #8A-3, Medellín",
    );
  });

  it("when he pasted his own link, then his link wins", () => {
    expect(mapsLinkFor({ name: "Mimo's", address: "Cra 35", city: "Medellín", mapsUrl: "https://maps.app.goo.gl/abc" }))
      .toBe("https://maps.app.goo.gl/abc");
  });

  it("when all we know is the name, then there is no button, because the search would land anywhere", () => {
    expect(mapsLinkFor({ name: "Mimo's" })).toBeNull();
    expect(mapsLinkFor({ name: "Mimo's", address: "  ", city: "", mapsUrl: " " })).toBeNull();
  });
});

describe("Given the restaurant form, which is longer than the screen", () => {
  /**
   * His screenshot: the navigation bar across the middle of the form, over the
   * Notas field, with Guardar and Borrar lugar below it. `flex-1` is
   * `flex: 1 1 0%` — it declares the natural height of the content box to be
   * zero. Chromium rescues it with `min-height: auto`; the WebKit on his phone
   * did not, so the page overflowed its own box and the sticky bar stopped
   * halfway down.
   */
  it("when the page is taller than the viewport, then the content box is never told its natural height is zero", () => {
    expect(CONTENT_CLASS).not.toMatch(/\bflex-1\b/);
    expect(CONTENT_CLASS).toMatch(/\bgrow\b/);
    expect(CONTENT_CLASS).toMatch(/\bshrink-0\b/);
  });

  it("when the content grows, then the bottom bar is still the thing that sticks", () => {
    expect(BOTTOM_BAR_CLASS).toMatch(/\bsticky\b/);
    expect(BOTTOM_BAR_CLASS).not.toMatch(/\bfixed\b/);
  });
});
