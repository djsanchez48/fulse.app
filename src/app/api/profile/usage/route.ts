import { NextResponse } from "next/server";
import { currentUser, unauthorized } from "@/lib/auth/current-user";
import { monthlyUsage } from "@/lib/ai/quota-guard";

/**
 * What this person has spent this month and what they are allowed. Ajustes
 * reads it so the cap is visible before somebody runs into it: a limit you
 * only discover by being refused is a bad limit.
 */
export async function GET() {
  try {
    const user = await currentUser();
    if (!user) return unauthorized();

    const { used, limit } = await monthlyUsage(user.id);
    return NextResponse.json({ used, limit });
  } catch (error) {
    console.error("Usage error:", error);
    return NextResponse.json(
      { error: "api_error.usage_fetch_failed" },
      { status: 500 },
    );
  }
}
