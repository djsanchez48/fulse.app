"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { AppHeader, BottomNav } from "@/components/layout/navbar";
import { CONTENT_CLASS, hidesAppChrome } from "@/lib/layout/app-shell";

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const bare = hidesAppChrome(pathname);

  // No scroll handling here on purpose: the document is what scrolls, so the
  // browser already brings a new screen to the top and puts you back where you
  // were when you go back. An effect resetting the scroll by route was measured
  // to be redundant going forward, and it would defeat the restoring.
  return (
    <>
      {!bare && <AppHeader />}
      <main className={CONTENT_CLASS}>{children}</main>
      {!bare && <BottomNav />}
    </>
  );
}
