"use client";

import { useEffect, useState } from "react";
import { useRouter, usePathname } from "next/navigation";

const PUBLIC_PATHS = ["/acceso", "/bienvenida"];

/** Recipe shared by link: there is no session or onboarding to check. */
const isPublicPage = (p: string) => p.startsWith("/r/");

/**
 * No longer decides whether there is a session: `src/proxy.ts` handles that on
 * the server, and the Auth.js cookie is httpOnly, so JS cannot read it — which
 * is precisely the point. All that is left here is the onboarding redirect.
 */
export function AuthGuard({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [onboardingChecked, setOnboardingChecked] = useState(false);

  useEffect(() => {
    if (PUBLIC_PATHS.includes(pathname) || isPublicPage(pathname)) return;
    if (onboardingChecked) return;

    fetch("/api/profile")
      .then((r) => (r.ok ? r.json() : null))
      .then((p) => {
        setOnboardingChecked(true);
        if (p && !p.onboardingCompletedAt) router.replace("/bienvenida");
      })
      .catch(() => setOnboardingChecked(true));
  }, [pathname, router, onboardingChecked]);

  return <>{children}</>;
}
