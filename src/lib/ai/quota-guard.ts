import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { isOverQuota, monthlyLimit, startOfMonth, type Usage } from "./quota";

/**
 * What this person has spent this month, counted from `AiGeneration` — the
 * table that records real calls to a paid model, which is the only thing that
 * reflects the bill. The counter in Ajustes used to count drafts instead, and
 * `/api/drafts` takes ten, so it could never pass ten.
 */
export async function monthlyUsage(userId: string, now: Date = new Date()): Promise<Usage> {
  const used = await prisma.aiGeneration.count({
    where: { userId, createdAt: { gte: startOfMonth(now) } },
  });
  return { used, limit: monthlyLimit(process.env.AI_MONTHLY_LIMIT) };
}

/**
 * The answer a route gives when somebody has used up their month, or `null`
 * when they have not. Checked BEFORE the model is called: a 429 that arrives
 * after the request has been paid for protects nothing.
 */
export async function overMonthlyQuota(userId: string): Promise<NextResponse | null> {
  if (!isOverQuota(await monthlyUsage(userId))) return null;
  return NextResponse.json({ error: "api_error.monthly_limit_reached" }, { status: 429 });
}
