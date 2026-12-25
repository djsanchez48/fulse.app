import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { currentUser, unauthorized } from "@/lib/auth/current-user";
import { generateShareToken, shareUrl } from "@/lib/recipes/public-link";

function origen(req: NextRequest): string {
  return process.env.NEXTAUTH_URL ?? process.env.AUTH_URL ?? req.nextUrl.origin;
}

/** Crea el link publico, o lo rota si ya existia (el anterior deja de servir). */
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const user = await currentUser();
    if (!user) return unauthorized();

    const existing = await prisma.recipe.findUnique({
      where: { id },
      select: { id: true, shareToken: true, userId: true },
    });
    // Not mine answers exactly like not there, so the id cannot be used to
    // confirm that someone else's recipe exists.
    if (!existing || existing.userId !== user.id) {
      return NextResponse.json({ error: "api_error.recipe_not_found" }, { status: 404 });
    }

    const anterior = existing.shareToken;
    const token = generateShareToken();

    const recipe = await prisma.recipe.update({
      where: { id },
      data: { shareToken: token, sharedAt: new Date() },
      select: { shareToken: true, sharedAt: true },
    });

    // The public page is served from cache: the old token's page must be
    // invalidated so a rotated link stops answering from it.
    if (anterior) revalidatePath(`/r/${anterior}`);
    revalidatePath(`/r/${token}`);

    return NextResponse.json({
      url: shareUrl(recipe.shareToken!, origen(req)),
      sharedAt: recipe.sharedAt,
    });
  } catch (error) {
    console.error("Share recipe error:", error);
    return NextResponse.json({ error: "api_error.link_create_failed" }, { status: 500 });
  }
}

/** Revoca el link: el token desaparece y la pagina publica pasa a 404. */
export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const user = await currentUser();
    if (!user) return unauthorized();

    const existing = await prisma.recipe.findUnique({
      where: { id },
      select: { shareToken: true, userId: true },
    });
    if (!existing || existing.userId !== user.id) {
      return NextResponse.json({ error: "api_error.recipe_not_found" }, { status: 404 });
    }

    await prisma.recipe.update({
      where: { id },
      data: { shareToken: null, sharedAt: null },
    });

    if (existing.shareToken) revalidatePath(`/r/${existing.shareToken}`);

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Revoke share error:", error);
    return NextResponse.json({ error: "api_error.link_revoke_failed" }, { status: 500 });
  }
}
