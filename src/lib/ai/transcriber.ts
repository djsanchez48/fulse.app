import { prisma } from "@/lib/prisma";

/**
 * Speech to text, through DeepSeek's `tools/asr` endpoint.
 *
 * This is not a chat completion, so it does not go through the OpenAI SDK like
 * the rest: it is a multipart upload of one audio file, and the answer is the
 * transcript. Spanish is among the languages it detects, and there is no
 * language parameter to pass — it works it out from the audio.
 */

/** The model name recorded in `AiGeneration`; there is no model to choose. */
export const ASR_MODEL = "asr";

/**
 * The most audio one request may carry.
 *
 * DeepSeek's own ceiling is 8 MiB, but a Vercel function receives about 4.5 MB
 * of request body, so the lower limit is ours. 90 s of 16 kHz mono fits in 2.9.
 */
export const MAX_AUDIO_BYTES = 4 * 1024 * 1024;

function asrUrl(): string {
  const base = process.env.DEEPSEEK_BASE_URL ?? "https://api.deepseek.com/v1";
  return `${base.replace(/\/$/, "")}/tools/asr`;
}

/**
 * Send the recording and return what was said.
 *
 * The audio is not stored anywhere: it arrives, it goes to DeepSeek, and the
 * text comes back. Nothing about the recording survives the request but the
 * row that says a paid call happened.
 */
export async function transcribe(userId: string, audio: Blob): Promise<string> {
  const form = new FormData();
  form.append("file", audio, "speech.wav");

  const response = await fetch(asrUrl(), {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.DEEPSEEK_API_KEY}` },
    body: form,
  });

  if (!response.ok) {
    throw new Error(`asr_failed_${response.status}`);
  }

  const body = (await response.json()) as { text?: unknown };
  const text = typeof body.text === "string" ? body.text.trim() : "";

  // Recorded even when the transcript is empty: an empty answer was still
  // charged by the second, and the monthly cap is counted from this table.
  await prisma.aiGeneration.create({
    data: { provider: "deepseek", model: ASR_MODEL, userId },
  });

  return text;
}
