import { describe, it, expect, vi, beforeEach } from "vitest";

/**
 * The microphone shipped inside a restaurant's own page, and that was still
 * work:
 *
 *   "el micrófono lo pusiste dentro […] es muy difícil de llegar a él. Me toca
 *    darle clic y después al micrófono"
 *   "quiero poder poner muy fácilmente un restaurante y ahorita lo siento muy
 *    engorroso"
 *
 * So the microphone moved out to the list, where adding happens, and one
 * dictated sentence now has to produce a whole place — name included, because
 * nobody typed it. See docs/HU-restaurantes.md, "Fase 1.7".
 */

const db = vi.hoisted(() => {
  const model = () => ({
    findMany: vi.fn(), findUnique: vi.fn(), findFirst: vi.fn(), create: vi.fn(),
    update: vi.fn(), delete: vi.fn(), deleteMany: vi.fn(), count: vi.fn(),
  });
  return { restaurant: model(), aiGeneration: model() };
});

const ai = vi.hoisted(() => ({ parseNewRestaurant: vi.fn() }));
const auth = vi.hoisted(() => ({ currentUser: vi.fn() }));

vi.mock("@/lib/prisma", () => ({ prisma: db }));
vi.mock("@/lib/ai/restaurant-parser", () => ({
  parseNewRestaurant: ai.parseNewRestaurant,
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

import { POST } from "@/app/api/ai/parse-new-restaurant/route";
import { fieldsForCreate, looksLikeASentence } from "@/lib/restaurants/quick-add";
import { applyCapture } from "@/lib/restaurants/capture";
import { cityShareText } from "@/lib/restaurants/share-list";
import { translations } from "../../src/lib/i18n";

const ME = "u_david";
const heard = "Carmen, en el Poblado, Medellín, comida italiana, hay que pedir la pizza de burrata";

const post = (body: unknown) =>
  new Request("http://localhost/api/ai/parse-new-restaurant", {
    method: "POST",
    body: JSON.stringify(body),
    headers: { "content-type": "application/json" },
  }) as never;

const answer = (over: Record<string, unknown> = {}) => ({
  name: "Carmen", city: "Medellín", zone: "El Poblado", cuisine: "italiana",
  favoriteDish: "pizza de burrata", priceRange: null, address: null,
  notes: null, status: null, rating: null, ...over,
});

beforeEach(() => {
  vi.clearAllMocks();
  auth.currentUser.mockResolvedValue({ id: ME, email: "quien@sea.test" });
  db.aiGeneration.count.mockResolvedValue(0);
  ai.parseNewRestaurant.mockResolvedValue(answer());
});

describe("Given David adding a place from the list, out loud", () => {
  it("when he says it all in one sentence, then the whole place comes back, name included", async () => {
    const res = await POST(post({ text: heard }));
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body).toMatchObject({
      name: "Carmen",
      city: "Medellín",
      zone: "El Poblado",
      cuisine: "italiana",
      favoriteDish: "pizza de burrata",
    });
  });

  it("when the sentence is read, then nothing is written yet", async () => {
    await POST(post({ text: heard }));

    // The list creates the place through the ordinary route, with its
    // ordinary validation. This one only reads.
    expect(db.restaurant.create).not.toHaveBeenCalled();
    expect(db.restaurant.update).not.toHaveBeenCalled();
  });

  it("when the sentence names a place, then that place lands with its address", () => {
    const place = fieldsForCreate(
      answer({ address: "Carrera 36 #10A-27" }) as never,
    );

    // This is the line he kept asking for: the address is there from the
    // start, so the list can answer "where is this?" without opening it.
    expect(place?.address).toBe("Carrera 36 #10A-27");
  });
});

describe("Given a dictation the model could not name", () => {
  it("when no name was heard, then no place is invented", async () => {
    ai.parseNewRestaurant.mockResolvedValue(answer({ name: null }));

    const res = await POST(post({ text: "un italiano muy bueno por el Poblado" }));

    expect(res.status).toBe(422);
    expect((await res.json()).error).toBe("api_error.place_name_not_heard");
    expect(db.restaurant.create).not.toHaveBeenCalled();
  });

  it("when the name is only spaces, then that is the same as no name", async () => {
    ai.parseNewRestaurant.mockResolvedValue(answer({ name: "   " }));

    const res = await POST(post({ text: heard }));

    expect(res.status).toBe(422);
  });
});

describe("Given what a sentence is allowed to cost", () => {
  it("when he just types a name, then no paid call is made at all", () => {
    // The page only calls this route for something sentence-shaped.
    expect(looksLikeASentence("Carmen")).toBe(false);
    expect(looksLikeASentence(heard)).toBe(true);
  });

  it("when nothing was said, then the model is never asked", async () => {
    const res = await POST(post({ text: "   " }));

    expect(res.status).toBe(400);
    expect((await res.json()).error).toBe("api_error.capture_text_required");
    expect(ai.parseNewRestaurant).not.toHaveBeenCalled();
  });

  it("when the text is longer than the cap, then the model is never asked", async () => {
    const res = await POST(post({ text: "a".repeat(2001) }));

    expect(res.status).toBe(400);
    expect((await res.json()).error).toBe("api_error.text_too_long");
    expect(ai.parseNewRestaurant).not.toHaveBeenCalled();
  });

  it("when the month's allowance is used up, then the model is never asked", async () => {
    db.aiGeneration.count.mockResolvedValue(99999);

    const res = await POST(post({ text: heard }));

    expect(res.status).toBe(429);
    expect((await res.json()).error).toBe("api_error.monthly_limit_reached");
    expect(ai.parseNewRestaurant).not.toHaveBeenCalled();
  });

  it("when nobody is signed in, then the model is never asked", async () => {
    auth.currentUser.mockResolvedValue(null);

    const res = await POST(post({ text: heard }));

    expect(res.status).toBe(401);
    expect(ai.parseNewRestaurant).not.toHaveBeenCalled();
  });

  it("when the model breaks, then the error is a key the app can translate", async () => {
    ai.parseNewRestaurant.mockRejectedValue(new Error("deepseek is having a day"));

    const res = await POST(post({ text: heard }));
    const { error } = await res.json();

    expect(res.status).toBe(500);
    expect(translations.es).toHaveProperty(error);
    expect(translations.en).toHaveProperty(error);
  });
});

describe("Given the words the list puts on screen", () => {
  it("when any of them is shown, then it exists in both languages", () => {
    for (const key of ["rest.add_dictate_hint", "rest.undo", "rest.add_placeholder",
                       "api_error.place_name_not_heard"]) {
      expect(translations.es, key).toHaveProperty(key);
      expect(translations.en, key).toHaveProperty(key);
    }
  });
});

/**
 * He added his first place by voice and sent a screenshot of the result:
 *
 *   "En colombia la direcciónes son números podrias ponerlo en numeros"
 *
 * The list said "sesenta y cuatro con cuarta", which is not an address anyone
 * can follow. See docs/HU-restaurantes.md, "Fase 1.8".
 */
describe("Given an address said out loud, which here is a number", () => {
  it("when he adds a place saying 'sesenta y cuatro con cuarta', then it is stored as 64 con 4", () => {
    const place = fieldsForCreate(answer({ address: "sesenta y cuatro con cuarta" }) as never);

    expect(place?.address).toBe("64 con 4");
  });

  it("when he dictates into a place that already exists, then the address is numbers there too", () => {
    const form = {
      city: null, zone: null, cuisine: null, favoriteDish: null,
      priceRange: null, address: null, notes: null,
      status: "pendiente", rating: null as number | null,
    };

    const { next } = applyCapture(form, { address: "calle setenta y dos con carrera once" });

    expect(next.address).toBe("calle 72 con carrera 11");
  });

  it("when the address was already written in digits, then nothing is touched", () => {
    const place = fieldsForCreate(answer({ address: "Calle 64 #4-21" }) as never);

    expect(place?.address).toBe("Calle 64 #4-21");
  });
});

/**
 * And the second thing he asked for in the same message:
 *
 *   "me gustaría poder compartir la lista de restaurantes por ciudad"
 */
describe("Given a friend asking where to eat in Bogotá", () => {
  it("when he shares that city, then the message carries the places with their addresses", () => {
    const text = cityShareText(
      "Bogotá",
      [{ name: "Same Same", address: "64 con 4", status: "pendiente" }],
      { heading: "Restaurantes en", headingNoCity: "Restaurantes",
        visited: "Visitado", wantToGo: "Quiero ir", dish: "pedir" },
    );

    expect(text).toContain("Restaurantes en Bogotá");
    expect(text).toContain("64 con 4");
  });

  it("when the words of that message are shown, then they exist in both languages", () => {
    for (const key of ["rest.share_city", "rest.share_heading", "rest.share_dish",
                       "rest.share_copied", "rest.share_failed"]) {
      expect(translations.es, key).toHaveProperty(key);
      expect(translations.en, key).toHaveProperty(key);
    }
  });
});
