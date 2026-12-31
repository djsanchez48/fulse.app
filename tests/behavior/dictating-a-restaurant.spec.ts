import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

/**
 * Phase 1.5 gave him a box to dictate into with the keyboard's own microphone,
 * because the browser's speech recognition does not work in an installed iOS
 * app. He did not accept it:
 *
 *   "como que no me gusta"
 *   "debería poder por ejemplo de un texto de dictate llenar los campos"
 *   "deepseek tiene voz ?"
 *
 * It does. So the phone records, DeepSeek transcribes, and the text lands in
 * the box. This file is that path, from the tap to the words. See
 * docs/HU-restaurantes.md, "Fase 1.6".
 */

const db = vi.hoisted(() => {
  const model = () => ({
    findMany: vi.fn(), findUnique: vi.fn(), findFirst: vi.fn(), create: vi.fn(),
    update: vi.fn(), delete: vi.fn(), deleteMany: vi.fn(), count: vi.fn(),
  });
  return { restaurant: model(), aiGeneration: model() };
});

const auth = vi.hoisted(() => ({ currentUser: vi.fn() }));

vi.mock("@/lib/prisma", () => ({ prisma: db }));
vi.mock("@/lib/auth/current-user", () => ({
  currentUser: auth.currentUser,
  unauthorized: () =>
    new Response(JSON.stringify({ error: "api_error.unauthorized" }), {
      status: 401,
      headers: { "content-type": "application/json" },
    }),
}));

import { POST } from "@/app/api/ai/transcribe/route";
import { MAX_AUDIO_BYTES } from "@/lib/ai/transcriber";
import { translations } from "../../src/lib/i18n";

const ME = "u_david";

/** A stand-in for the WAV the phone builds; the route only checks its size. */
const recording = (bytes = 2048) =>
  new Blob([new Uint8Array(bytes)], { type: "audio/wav" });

function post(audio: Blob | null = recording()) {
  const form = new FormData();
  if (audio) form.append("file", audio, "speech.wav");
  return new Request("http://localhost/api/ai/transcribe", {
    method: "POST",
    body: form,
  }) as never;
}

const deepseekSays = (text: string) =>
  new Response(JSON.stringify({ request_id: "r_1", text, duration_ms: 3200 }), {
    status: 200,
    headers: { "content-type": "application/json" },
  });

let fetchMock: ReturnType<typeof vi.fn>;

beforeEach(() => {
  vi.clearAllMocks();
  process.env.DEEPSEEK_API_KEY = "test-key-not-a-real-one";
  auth.currentUser.mockResolvedValue({ id: ME, email: "quien@sea.test" });
  db.aiGeneration.count.mockResolvedValue(0);
  db.aiGeneration.create.mockResolvedValue({ id: "g_1" });
  fetchMock = vi.fn().mockResolvedValue(deepseekSays("Mimo's, en el Poblado, pizza"));
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("Given David dictating a place into the capture box", () => {
  it("when he stops recording, then the words come back as text", async () => {
    const res = await POST(post());
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body.text).toBe("Mimo's, en el Poblado, pizza");
  });

  it("when the audio is transcribed, then nothing is written to the place itself", async () => {
    await POST(post());

    // The transcript fills the box, not the database. Guardar is still his.
    expect(db.restaurant.update).not.toHaveBeenCalled();
    expect(db.restaurant.create).not.toHaveBeenCalled();
  });

  it("when the audio goes out, then it goes to DeepSeek's speech endpoint as a file", async () => {
    await POST(post());

    const [url, init] = fetchMock.mock.calls[0];
    expect(String(url)).toMatch(/\/tools\/asr$/);
    expect(init.method).toBe("POST");
    expect(init.headers.Authorization).toBe("Bearer test-key-not-a-real-one");
    expect(init.body).toBeInstanceOf(FormData);
    expect(init.body.get("file")).toBeInstanceOf(Blob);
  });

  it("when a transcription is paid for, then it is recorded so the monthly cap counts it", async () => {
    await POST(post());

    expect(db.aiGeneration.create).toHaveBeenCalledTimes(1);
    expect(db.aiGeneration.create.mock.calls[0][0].data).toMatchObject({
      provider: "deepseek",
      model: "asr",
      userId: ME,
    });
  });
});

describe("Given a recording that cannot be used", () => {
  it("when no audio arrives at all, then it says so without paying for a call", async () => {
    const res = await POST(post(null));

    expect(res.status).toBe(400);
    expect((await res.json()).error).toBe("api_error.audio_required");
    expect(fetchMock).not.toHaveBeenCalled();
    expect(db.aiGeneration.create).not.toHaveBeenCalled();
  });

  it("when the file is empty, then it says so without paying for a call", async () => {
    const res = await POST(post(new Blob([], { type: "audio/wav" })));

    expect(res.status).toBe(400);
    expect((await res.json()).error).toBe("api_error.audio_required");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("when the recording is bigger than the upload allows, then it is refused here", async () => {
    const res = await POST(post(recording(MAX_AUDIO_BYTES + 1)));

    expect(res.status).toBe(400);
    expect((await res.json()).error).toBe("api_error.audio_too_long");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("when the microphone heard no words, then it says that instead of filling nothing", async () => {
    fetchMock.mockResolvedValue(deepseekSays("   "));

    const res = await POST(post());

    expect(res.status).toBe(422);
    expect((await res.json()).error).toBe("api_error.audio_not_understood");
  });

  it("when DeepSeek refuses the audio, then the error is a key the app can translate", async () => {
    fetchMock.mockResolvedValue(new Response("bad audio", { status: 400 }));

    const res = await POST(post());
    const { error } = await res.json();

    expect(res.status).toBe(500);
    expect(error).toBe("api_error.transcribe_failed");
    expect(translations.es).toHaveProperty(error);
    expect(translations.en).toHaveProperty(error);
  });
});

describe("Given who is asking and what is left of the month", () => {
  it("when nobody is signed in, then the microphone costs nothing", async () => {
    auth.currentUser.mockResolvedValue(null);

    const res = await POST(post());

    expect(res.status).toBe(401);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(db.aiGeneration.create).not.toHaveBeenCalled();
  });

  it("when the month's allowance is used up, then the audio is never sent", async () => {
    db.aiGeneration.count.mockResolvedValue(99999);

    const res = await POST(post());

    expect(res.status).toBe(429);
    expect((await res.json()).error).toBe("api_error.monthly_limit_reached");
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("Given the words the dictation puts on screen", () => {
  it("when any of them is shown, then it exists in both languages", () => {
    const keys = [
      "rest.dictate", "rest.dictate_stop", "rest.dictate_working",
      "rest.dictate_denied", "rest.dictate_silent", "rest.dictate_limit",
      "rest.capture_note_mic", "api_error.audio_required",
      "api_error.audio_too_long", "api_error.audio_not_understood",
      "api_error.transcribe_failed",
    ];
    for (const key of keys) {
      expect(translations.es, key).toHaveProperty(key);
      expect(translations.en, key).toHaveProperty(key);
    }
  });
});
