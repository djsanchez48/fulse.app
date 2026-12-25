import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { currentUser, unauthorized } from "@/lib/auth/current-user";
import { extractEventPayloads, trackEvents } from "@/lib/insights/track";

export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const user = await currentUser();
    if (!user) return unauthorized();

    const draft = await prisma.generationDraft.findUnique({ where: { id } });
    // Someone else's draft is not theirs to delete, and not theirs to learn
    // from either: answering the same way whether it is missing or not mine
    // keeps the id from telling them it exists.
    if (!draft || draft.userId !== user.id) {
      return NextResponse.json({ error: "api_error.draft_not_found" }, { status: 404 });
    }

    await prisma.generationDraft.delete({
      where: { id },
    });

    {
      const recipe = draft.recipeJson as Record<string, unknown>;
      const tags = (recipe.tags as string[]) ?? [];
      const nutriBadges = (recipe.nutriBadges as string[]) ?? [];
      const ingredients = ((recipe.ingredients as Array<{ name: string } | string>) ?? [])
        .map((i) => (typeof i === "string" ? { name: i } : i));

      const discardEvents = extractEventPayloads(
        "draft_discarded",
        { ingredients, tags, badges: nutriBadges },
        -1,
      );
      trackEvents(user.id, discardEvents).catch((err) => console.error("trackEvents error:", err));
    }

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Delete draft error:", error);
    return NextResponse.json(
      { error: "api_error.draft_delete_failed" },
      { status: 500 },
    );
  }
}
