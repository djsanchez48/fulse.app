import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { currentUser, unauthorized } from "@/lib/auth/current-user";

export async function GET() {
  try {
    const user = await currentUser();
    if (!user) return unauthorized();

    const drafts = await prisma.generationDraft.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: "desc" },
      take: 10,
    });

    return NextResponse.json(drafts);
  } catch (error) {
    console.error("Drafts error:", error);
    return NextResponse.json(
      { error: "api_error.drafts_fetch_failed" },
      { status: 500 },
    );
  }
}
