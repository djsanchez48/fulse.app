"use client";

import { Clock, Bookmark, Link as LinkIcon } from "lucide-react";
import Link from "next/link";
import { Card, CardContent } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { useI18n } from "@/lib/i18n-context";

interface RecipeListItemProps {
  recipe: {
    id: string; title: string; description: string | null;
    prepTimeMinutes: number | null; cookTimeMinutes: number | null;
    tags: string[]; source?: string; shareToken?: string | null;
    collections: { collection: { id: string; name: string; emoji: string | null } }[];
  };
}

export function RecipeListItem({ recipe }: RecipeListItemProps) {
  const { t } = useI18n();
  const totalTime = (recipe.prepTimeMinutes ?? 0) + (recipe.cookTimeMinutes ?? 0);

  return (
    <Link href={`/recipes/${recipe.id}`}>
      {/* No border: on hover the card should feel like it lifts, not like its
          outline gets painted in. */}
      <Card className="group transition-shadow hover:shadow-md">
        <CardContent className="p-4">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <h3 className="truncate text-base font-semibold tracking-tight">{recipe.title}</h3>
                {recipe.shareToken && (
                  <LinkIcon className="h-3.5 w-3.5 shrink-0 text-orange-500" aria-label={t("recipes.shared")}>
                    <title>{t("recipes.shared")}</title>
                  </LinkIcon>
                )}
              </div>
              {recipe.description && (
                <p className="mt-1 line-clamp-2 text-sm leading-relaxed text-zinc-500 dark:text-zinc-400">
                  {recipe.description}
                </p>
              )}
              <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                {recipe.source === "imported" && <Chip variant="status">{t("import.badge")}</Chip>}
                {totalTime > 0 && (
                  <Chip variant="neutral"><Clock className="h-3 w-3" />{totalTime} {t("card.minutes")}</Chip>
                )}
                {recipe.tags?.slice(0, 3).map((tag) => (
                  <Chip key={tag} variant="accent">{tag}</Chip>
                ))}
              </div>
              {recipe.collections.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-2">
                  {recipe.collections.map((rc) => (
                    <span key={rc.collection.id} className="text-xs text-zinc-400 dark:text-zinc-500">
                      {rc.collection.emoji} {rc.collection.name}
                    </span>
                  ))}
                </div>
              )}
            </div>
            {/* hover-only: decorative, not a control — the whole row is a Link */}
            <Bookmark className="mt-0.5 h-4 w-4 shrink-0 text-zinc-300 opacity-0 transition-opacity group-hover:opacity-100 dark:text-zinc-600" />
          </div>
        </CardContent>
      </Card>
    </Link>
  );
}
