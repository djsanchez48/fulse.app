import { NextRequest, NextResponse } from "next/server";
import { transcribe, MAX_AUDIO_BYTES } from "@/lib/ai/transcriber";
import { currentUser, unauthorized } from "@/lib/auth/current-user";
import { overMonthlyQuota } from "@/lib/ai/quota-guard";

/**
 * What the microphone heard, as text.
 *
 * It writes nothing but the usage row: the transcript goes back to the page and
 * lands in the capture box, where it can be read and corrected before it fills
 * a single field.
 */
export async function POST(req: NextRequest) {
  try {
    const user = await currentUser();
    if (!user) return unauthorized();

    const over = await overMonthlyQuota(user.id);
    if (over) return over;

    const form = await req.formData();
    const file = form.get("file");

    if (!(file instanceof Blob) || file.size === 0) {
      return NextResponse.json({ error: "api_error.audio_required" }, { status: 400 });
    }
    if (file.size > MAX_AUDIO_BYTES) {
      return NextResponse.json({ error: "api_error.audio_too_long" }, { status: 400 });
    }

    const text = await transcribe(user.id, file);
    if (text === "") {
      return NextResponse.json({ error: "api_error.audio_not_understood" }, { status: 422 });
    }

    return NextResponse.json({ text });
  } catch (error) {
    console.error("Transcribe error:", error);
    return NextResponse.json({ error: "api_error.transcribe_failed" }, { status: 500 });
  }
}
