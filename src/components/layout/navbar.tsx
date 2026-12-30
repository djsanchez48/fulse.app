"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Sparkles, BookOpen, UtensilsCrossed, Settings } from "lucide-react";
import { cn } from "@/lib/utils";
import { useI18n } from "@/lib/i18n-context";
import { BOTTOM_BAR_CLASS, TOP_BAR_CLASS } from "@/lib/layout/app-shell";

export function AppHeader() {
  const { t } = useI18n();

  return (
    <header className={TOP_BAR_CLASS}>
      <div className="mx-auto flex h-14 max-w-xl items-center justify-center px-4">
        <Link href="/" className="flex items-center gap-2 text-lg font-bold tracking-tight">
          <span className="text-orange-500 text-xl">🍳</span>
          <span>{t("app.title")}</span>
        </Link>
      </div>
    </header>
  );
}

export function BottomNav() {
  const { t } = useI18n();
  const pathname = usePathname();

  const navTabs = [
    { href: "/", label: t("nav.create"), icon: Sparkles },
    { href: "/recipes", label: t("nav.recipes"), icon: BookOpen },
    // "Mi nevera" used to be here. It is not a place you go to, it is an
    // action you fire: a photo in, a recipe out, nothing kept between visits.
    // A tab should lead somewhere with content of its own, and the list of
    // places does. It now lives as a button on the create screen.
    // See docs/HU-restaurantes.md.
    { href: "/restaurantes", label: t("nav.restaurants"), icon: UtensilsCrossed },
    { href: "/settings", label: t("nav.settings"), icon: Settings },
  ];

  return (
    <nav className={BOTTOM_BAR_CLASS}>
      <div className="mx-auto flex max-w-xl items-center justify-around h-16">
        {navTabs.map((tab) => {
          const isActive = pathname === tab.href;
          const Icon = tab.icon;
          return (
            <Link
              key={tab.href}
              href={tab.href}
              className={cn(
                "flex flex-col items-center gap-0.5 px-3 py-1.5 text-xs font-medium transition-colors",
                isActive
                  ? "text-orange-600 dark:text-orange-400"
                  : "text-zinc-500 hover:text-zinc-700 dark:text-zinc-400 dark:hover:text-zinc-300"
              )}
            >
              <Icon className="h-5 w-5" />
              <span>{tab.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
