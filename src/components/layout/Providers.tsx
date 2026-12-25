"use client";

import { I18nProvider } from "@/lib/i18n-context";
import { AppShell } from "@/components/layout/AppShell";
import { AuthGuard } from "@/components/layout/AuthGuard";
import { useEffect } from "react";
import type { ReactNode } from "react";

export function Providers({ children }: { children: ReactNode }) {
  useEffect(() => {
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    }
  }, []);

  return (
    <I18nProvider>
      <AuthGuard>
        <AppShell>{children}</AppShell>
      </AuthGuard>
    </I18nProvider>
  );
}
