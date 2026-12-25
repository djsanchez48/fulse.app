/**
 * How many AI calls one person gets in a month.
 *
 * Nothing here touches the database or the network: these are the rules, so
 * they can be tested as rules. The counting lives in `quota-guard.ts`.
 *
 * See docs/HU-tope-de-gasto-por-persona.md.
 */

/**
 * Five a day. Picked against real use rather than a round number: on the day
 * the cap was written David was at 33 for the month with a week to go, so a
 * limit of 60 would have been a ceiling on the person who uses the app most,
 * for a crowd that has not arrived yet. With eleven people the worst case is
 * still a ceiling — 1.650 calls a month, not infinity.
 */
export const DEFAULT_MONTHLY_LIMIT = 150;

/**
 * Reads the limit from configuration, falling back rather than trusting a
 * nonsense value: an `AI_MONTHLY_LIMIT` of "abc" or "-5" must not turn into a
 * cap of zero that locks everyone out, nor into no cap at all.
 */
export function monthlyLimit(raw: string | undefined | null): number {
  if (raw === undefined || raw === null || raw.trim() === "") return DEFAULT_MONTHLY_LIMIT;
  const n = Number(raw);
  if (!Number.isInteger(n) || n <= 0) return DEFAULT_MONTHLY_LIMIT;
  return n;
}

/** The first instant of the calendar month, which is when the count resets. */
export function startOfMonth(now: Date): Date {
  return new Date(now.getFullYear(), now.getMonth(), 1);
}

export interface Usage {
  used: number;
  limit: number;
}

/** Never negative: "-3 left" is not a thing anybody should read. */
export function remaining({ used, limit }: Usage): number {
  return Math.max(limit - used, 0);
}

/**
 * `>=`, not `>`: with a limit of 60 and 60 already spent, the next call is the
 * sixty-first and does not belong to this month.
 */
export function isOverQuota({ used, limit }: Usage): boolean {
  return used >= limit;
}
