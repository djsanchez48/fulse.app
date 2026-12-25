import { NextRequest, NextResponse } from "next/server";
import { parseRecipe } from "@/lib/ai/recipe-parser";
import { currentUser, unauthorized } from "@/lib/auth/current-user";
import { overMonthlyQuota } from "@/lib/ai/quota-guard";

export async function POST(req: NextRequest) {
  try {
    const user = await currentUser();
    if (!user) return unauthorized();
    const over = await overMonthlyQuota(user.id);
    if (over) return over;
    const { text } = await req.json();

    if (!text || typeof text !== "string") {
      return NextResponse.json(
        { error: "api_error.recipe_text_required" },
        { status: 400 },
      );
    }

    if (text.length > 15000) {
      return NextResponse.json(
        { error: "api_error.text_too_long" },
        { status: 400 },
      );
    }

    const result = await parseRecipe(user.id, text);
    return NextResponse.json(result);
  } catch (error) {
    console.error("Parse recipe error:", error);
    return NextResponse.json(
      { error: "api_error.recipe_parse_failed" },
      { status: 500 },
    );
  }
}
