import { NextRequest, NextResponse } from "next/server";
import { detectIngredientsFromImage } from "@/lib/ai/vision";
import { currentUser, unauthorized } from "@/lib/auth/current-user";
import { overMonthlyQuota } from "@/lib/ai/quota-guard";

export async function POST(req: NextRequest) {
  try {
    const user = await currentUser();
    if (!user) return unauthorized();
    const over = await overMonthlyQuota(user.id);
    if (over) return over;
    const { image } = await req.json();

    if (!image) {
      return NextResponse.json(
        { error: "api_error.image_required" },
        { status: 400 },
      );
    }

    const ingredients = await detectIngredientsFromImage(user.id, image);
    return NextResponse.json({ ingredients });
  } catch (error) {
    console.error("Vision error:", error);
    return NextResponse.json(
      { error: "api_error.ingredients_detect_failed" },
      { status: 500 },
    );
  }
}
