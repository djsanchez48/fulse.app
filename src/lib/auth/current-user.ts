import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { normalizeEmail } from "@/lib/allowlist";

export interface CurrentUser {
  id: string;
  email: string;
}

/**
 * The person behind this request, created on their first one.
 *
 * Keyed by the normalised email, the same way the allowlist is: Google does not
 * promise to keep the dots the way they were typed, so without normalising, the
 * same person could end up with two accounts and half their recipes in each.
 *
 * There is no row in the database until someone actually uses the app. The
 * allowlist says who may come in; this says who has.
 */
export async function currentUser(): Promise<CurrentUser | null> {
  const session = await auth();
  const email = session?.user?.email;
  if (!email) return null;

  const normalised = normalizeEmail(email);
  // upsert and not find-then-create: two requests arriving together on someone's
  // very first visit would both find nothing and both try to insert.
  const user = await prisma.user.upsert({
    where: { email: normalised },
    update: {},
    create: { email: normalised, name: session.user?.name ?? null },
  });

  return { id: user.id, email: user.email };
}

/**
 * What a route answers when it cannot tell who is asking. `src/proxy.ts` already
 * turns anonymous API calls away, so this should be unreachable — but the proxy
 * went silently dead once before when Next renamed the file, and that is exactly
 * the kind of failure that must not end in one person reading another's data.
 */
export function unauthorized(): NextResponse {
  return NextResponse.json({ error: "api_error.unauthorized" }, { status: 401 });
}
