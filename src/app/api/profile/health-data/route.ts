import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { currentUser, unauthorized } from "@/lib/auth/current-user";

export async function DELETE() {
  try {
    const user = await currentUser();
    if (!user) return unauthorized();

    await prisma.userProfile.update({
      where: { userId: user.id },
      data: {
        age: null,
        weightKg: null,
        heightCm: null,
        activityLevel: null,
        biologicalSex: null,
        healthDataConsentAt: null,
      },
    });
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Delete health data error:", error);
    return NextResponse.json(
      { error: "api_error.health_data_delete_failed" },
      { status: 500 },
    );
  }
}
