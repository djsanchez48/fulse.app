import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

// No user filter here on purpose: ingredients are a shared catalogue, not
// anybody's data. "tomate" is the same tomato for everyone.

export async function GET() {
  try {
    const ingredients = await prisma.ingredient.findMany({
      orderBy: { name: "asc" },
      include: {
        _count: { select: { recipes: true } },
      },
    });

    return NextResponse.json(ingredients);
  } catch (error) {
    console.error("Ingredients error:", error);
    return NextResponse.json(
      { error: "api_error.ingredients_fetch_failed" },
      { status: 500 },
    );
  }
}
