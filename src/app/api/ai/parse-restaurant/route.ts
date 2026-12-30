import { NextRequest, NextResponse } from "next/server";
import { parseRestaurant, MAX_CAPTURE_LENGTH } from "@/lib/ai/restaurant-parser";
import { currentUser, unauthorized } from "@/lib/auth/current-user";
import { overMonthlyQuota } from "@/lib/ai/quota-guard";

/**
 * Reads a dictated note into the fields of a restaurant form.
 *
 * It writes nothing. The answer goes back to the page, the page fills the
 * boxes, and the person presses Guardar — the same promise the import screen
 * makes: nothing reaches the database without being seen.
 */
export async function POST(req: NextRequest) {
  try {
    const user = await currentUser();
    if (!user) return unauthorized();

    const over = await overMonthlyQuota(user.id);
    if (over) return over;

    const { name, text } = await req.json();

    if (!text || typeof text !== "string" || text.trim() === "") {
      return NextResponse.json({ error: "api_error.capture_text_required" }, { status: 400 });
    }
    if (text.length > MAX_CAPTURE_LENGTH) {
      return NextResponse.json({ error: "api_error.text_too_long" }, { status: 400 });
    }
    if (typeof name !== "string" || name.trim() === "") {
      return NextResponse.json({ error: "api_error.name_required" }, { status: 400 });
    }

    return NextResponse.json(await parseRestaurant(user.id, name.trim(), text));
  } catch (error) {
    console.error("Parse restaurant error:", error);
    return NextResponse.json({ error: "api_error.capture_parse_failed" }, { status: 500 });
  }
}
