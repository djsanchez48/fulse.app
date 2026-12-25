import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { currentUser, unauthorized } from "@/lib/auth/current-user";

export async function GET() {
  try {
    const user = await currentUser();
    if (!user) return unauthorized();
    const profile = await prisma.userProfile.findUnique({
      where: { userId: user.id },
      select: { knowledgeProfile: true },
    });

    return NextResponse.json({ knowledgeProfile: profile?.knowledgeProfile ?? "" });
  } catch (error) {
    console.error("Get knowledge error:", error);
    return NextResponse.json({ error: "api_error.knowledge_fetch_failed" }, { status: 500 });
  }
}

export async function PUT(req: NextRequest) {
  try {
    const user = await currentUser();
    if (!user) return unauthorized();
    const { knowledgeProfile } = await req.json();

    if (typeof knowledgeProfile !== "string") {
      return NextResponse.json({ error: "api_error.text_required" }, { status: 400 });
    }

    await prisma.userProfile.upsert({
      where: { userId: user.id },
      update: { knowledgeProfile },
      create: { userId: user.id, knowledgeProfile },
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Update knowledge error:", error);
    return NextResponse.json({ error: "api_error.knowledge_save_failed" }, { status: 500 });
  }
}
