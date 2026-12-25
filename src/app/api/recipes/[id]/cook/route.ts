import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { currentUser, unauthorized } from "@/lib/auth/current-user";
import { extractEventPayloads, trackEvents } from "@/lib/insights/track";

export async function POST(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const user = await currentUser();
    if (!user) return unauthorized();

    const recipe = await prisma.recipe.findUnique({
      where: { id },
      include: {
        ingredients: { include: { ingredient: true } },
        collections: { include: { collection: true } },
      },
    });

    // Not mine answers exactly like not there, so the id cannot be used to
    // confirm that someone else's recipe exists.
    if (!recipe || recipe.userId !== user.id) {
      return NextResponse.json({ error: "api_error.recipe_not_found" }, { status: 404 });
    }

    const updated = await prisma.recipe.update({
      where: { id },
      data: {
        cookedCount: { increment: 1 },
        lastCookedAt: new Date(),
      },
      include: {
        ingredients: { include: { ingredient: true } },
        collections: { include: { collection: true } },
      },
    });

    const cookEvents = extractEventPayloads(
      "recipe_cooked",
      {
        ingredients: recipe.ingredients.map((ri) => ({ name: ri.ingredient.name })),
        tags: recipe.tags,
        badges: recipe.nutriBadges,
      },
      3,
      id,
    );
    trackEvents(user.id, cookEvents).catch((err) => console.error("trackEvents error:", err));

    return NextResponse.json(updated);
  } catch (error) {
    console.error("Cook recipe error:", error);
    return NextResponse.json({ error: "api_error.cook_mark_failed" }, { status: 500 });
  }
}
