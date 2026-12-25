import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { currentUser, unauthorized } from "@/lib/auth/current-user";

export async function GET() {
  try {
    const user = await currentUser();
    if (!user) return unauthorized();
    const profile = await prisma.userProfile.findUnique({
      where: { userId: user.id },
      select: { memoryProfile: true, memoryEnabled: true },
    });

    const recentEvents = await prisma.preferenceEvent.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: "desc" },
      take: 20,
      select: { id: true, type: true, entity: true, value: true, weight: true, createdAt: true },
    });

    return NextResponse.json({
      memoryProfile: profile?.memoryProfile ?? {},
      memoryEnabled: profile?.memoryEnabled ?? true,
      recentEvents,
    });
  } catch (error) {
    console.error("Get memory error:", error);
    return NextResponse.json({ error: "api_error.memory_fetch_failed" }, { status: 500 });
  }
}

export async function PUT(req: NextRequest) {
  try {
    const user = await currentUser();
    if (!user) return unauthorized();
    const body = await req.json();
    const { memoryProfile } = body;

    await prisma.userProfile.update({
      where: { userId: user.id },
      data: {
        memoryProfile: {
          ...(memoryProfile as object),
          updatedAt: new Date().toISOString(),
        },
      },
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Update memory error:", error);
    return NextResponse.json({ error: "api_error.memory_update_failed" }, { status: 500 });
  }
}

export async function DELETE() {
  try {
    const user = await currentUser();
    if (!user) return unauthorized();
    await prisma.$transaction([
      // Was deleteMany() with no filter at all: one person asking the app to
      // forget them would have wiped what it learned about everybody.
      prisma.preferenceEvent.deleteMany({ where: { userId: user.id } }),
      prisma.userProfile.update({
        where: { userId: user.id },
        data: { memoryProfile: {} },
      }),
    ]);

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Delete memory error:", error);
    return NextResponse.json({ error: "api_error.memory_delete_failed" }, { status: 500 });
  }
}
