import { NextRequest, NextResponse } from "next/server";
import { detectIngredientsFromImage } from "@/lib/ai/vision";
import { currentUser, unauthorized } from "@/lib/auth/current-user";

export async function POST(req: NextRequest) {
  try {
    const user = await currentUser();
    if (!user) return unauthorized();
    void user; // identified for the per-person spend cap, step 7 of the plan
    const { image } = await req.json();

    if (!image) {
      return NextResponse.json(
        { error: "api_error.image_required" },
        { status: 400 },
      );
    }

    const ingredients = await detectIngredientsFromImage(image);
    return NextResponse.json({ ingredients });
  } catch (error) {
    console.error("Vision error:", error);
    return NextResponse.json(
      { error: "api_error.ingredients_detect_failed" },
      { status: 500 },
    );
  }
}
