"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import type { ReactNode } from "react";
import { AppHeader, BottomNav } from "@/components/layout/navbar";
import { SCROLL_AREA_CLASS, hidesAppChrome } from "@/lib/layout/app-shell";

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const scrollArea = useRef<HTMLElement>(null);
  const bare = hidesAppChrome(pathname);

  // The content scrolls in here, not in the document, so the browser's own
  // scroll restoration does not apply: without this, opening a recipe from a
  // scrolled list dropped you halfway down the new screen.
  useEffect(() => {
    scrollArea.current?.scrollTo(0, 0);
  }, [pathname]);

  return (
    <>
      {!bare && <AppHeader />}
      <main ref={scrollArea} className={SCROLL_AREA_CLASS}>
        {children}
      </main>
      {!bare && <BottomNav />}
    </>
  );
}
