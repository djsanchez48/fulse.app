import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { isPublicPath } from "@/lib/auth-paths";

// Next 16 renamed `middleware.ts` to `proxy.ts`: under the old name the file
// simply stops running and the app is left with no authentication at all, with
// no visible error. It must live at the app/ level (i.e. src/), not at the repo
// root.
export const proxy = auth((request) => {
  const { pathname } = request.nextUrl;
  if (isPublicPath(pathname)) return NextResponse.next();

  if (request.auth) return NextResponse.next();

  if (pathname.startsWith("/api/")) {
    return NextResponse.json({ error: "api_error.unauthorized" }, { status: 401 });
  }

  const loginUrl = new URL("/acceso", request.url);
  loginUrl.searchParams.set("next", pathname);
  return NextResponse.redirect(loginUrl);
});
