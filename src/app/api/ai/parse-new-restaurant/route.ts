import { NextRequest, NextResponse } from "next/server";
import { parseNewRestaurant, MAX_CAPTURE_LENGTH } from "@/lib/ai/restaurant-parser";
import { currentUser, unauthorized } from "@/lib/auth/current-user";
import { overMonthlyQuota } from "@/lib/ai/quota-guard";

/**
 * One dictated sentence read into the fields of a place that does not exist
 * yet — the name included, because nobody typed it.
 *
 * Like its sibling `/api/ai/parse-restaurant`, it writes nothing: the answer
 * goes back to the list, which then creates the place through the ordinary
 * `POST /api/restaurants`, with its ordinary validation.
 */
export async function POST(req: NextRequest) {
  try {
    const user = await currentUser();
    if (!user) return unauthorized();

    const over = await overMonthlyQuota(user.id);
    if (over) return over;

    const { text } = await req.json();

    if (!text || typeof text !== "string" || text.trim() === "") {
      return NextResponse.json({ error: "api_error.capture_text_required" }, { status: 400 });
    }
    if (text.length > MAX_CAPTURE_LENGTH) {
      return NextResponse.json({ error: "api_error.text_too_long" }, { status: 400 });
    }

    const parsed = await parseNewRestaurant(user.id, text);

    // No name, no place. A list of restaurants nobody can recognise is worse
    // than one line typed by hand, so the sentence goes back for a name.
    if (!parsed.name || parsed.name.trim() === "") {
      return NextResponse.json({ error: "api_error.place_name_not_heard" }, { status: 422 });
    }

    return NextResponse.json(parsed);
  } catch (error) {
    console.error("Parse new restaurant error:", error);
    return NextResponse.json({ error: "api_error.capture_parse_failed" }, { status: 500 });
  }
}
