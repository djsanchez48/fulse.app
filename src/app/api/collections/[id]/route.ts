import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { currentUser, unauthorized } from "@/lib/auth/current-user";

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const user = await currentUser();
    if (!user) return unauthorized();

    const { name, emoji } = await req.json();

    // Someone else's list answers exactly like one that does not exist: the
    // id must not become a way of finding out what other people have.
    const existing = await prisma.collection.findUnique({ where: { id } });
    if (!existing || existing.userId !== user.id) {
      return NextResponse.json(
        { error: "api_error.collection_not_found" },
        { status: 404 },
      );
    }

    const collection = await prisma.collection.update({
      where: { id },
      data: {
        ...(name !== undefined && { name }),
        ...(emoji !== undefined && { emoji }),
      },
      include: { _count: { select: { recipes: true } } },
    });

    return NextResponse.json(collection);
  } catch (error) {
    console.error("Update collection error:", error);
    return NextResponse.json(
      { error: "api_error.collection_update_failed" },
      { status: 500 },
    );
  }
}

export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const user = await currentUser();
    if (!user) return unauthorized();

    const existing = await prisma.collection.findUnique({ where: { id } });
    if (!existing || existing.userId !== user.id) {
      return NextResponse.json(
        { error: "api_error.collection_not_found" },
        { status: 404 },
      );
    }

    await prisma.collection.delete({ where: { id } });

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Delete collection error:", error);
    return NextResponse.json(
      { error: "api_error.collection_delete_failed" },
      { status: 500 },
    );
  }
}
