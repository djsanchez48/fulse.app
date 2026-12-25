"use client";

import { useState } from "react";
import { Trash2, Bookmark } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { useI18n } from "@/lib/i18n-context";
import { TAP_TARGET_CLASS } from "@/lib/layout/touch";
import type { GeneratedRecipe } from "@/types/schemas";

interface DraftCardProps {
  draft: { id: string; prompt: string; recipeJson: GeneratedRecipe; createdAt: string };
  onDelete: (id: string) => void;
  onView: (recipe: GeneratedRecipe) => void;
  onSave: (recipe: GeneratedRecipe) => void;
}

export function DraftCard({ draft, onDelete, onView, onSave }: DraftCardProps) {
  const { t, lang } = useI18n();
  const [deleting, setDeleting] = useState(false);

  return (
    <Card className="transition-colors hover:border-orange-200 dark:hover:border-orange-800">
      <CardContent className="flex items-center gap-1 p-2">
        {/*
          Opening the draft is what you expect from tapping the card, and until
          now the card had no handler at all: the only way in was an eye button
          that stayed invisible without a mouse. The actions are siblings of this
          button, not children, so there are no nested buttons and no need to
          stop the event.
        */}
        <button
          onClick={() => onView(draft.recipeJson)}
          className="min-w-0 flex-1 rounded-lg px-2 py-1.5 text-left"
          title={t("draft.view")}
        >
          <p className="truncate text-sm font-medium">{draft.recipeJson.title || t("draft.untitled")}</p>
          <p className="truncate text-xs text-zinc-500 dark:text-zinc-400">
            &quot;{draft.prompt}&quot; · {new Date(draft.createdAt).toLocaleDateString(lang === "en" ? "en-US" : "es-CO", { day: "numeric", month: "short" })}
          </p>
        </button>

        <button
          onClick={() => onSave(draft.recipeJson)}
          className={`${TAP_TARGET_CLASS} rounded-lg hover:bg-orange-100 dark:hover:bg-orange-900/30`}
          title={t("draft.save")}
        >
          <Bookmark className="h-5 w-5 text-orange-500" />
        </button>

        <button
          onClick={async () => {
            // Asked for since the button became visible: before it was hidden
            // behind hover, so it was never hit by accident.
            if (!confirm(t("draft.discard_confirm"))) return;
            setDeleting(true);
            await fetch(`/api/drafts/${draft.id}`, { method: "DELETE" });
            onDelete(draft.id);
            setDeleting(false);
          }}
          disabled={deleting}
          className={`${TAP_TARGET_CLASS} rounded-lg hover:bg-red-100 disabled:opacity-40 dark:hover:bg-red-900/30`}
          title={t("draft.discard")}
        >
          <Trash2 className="h-5 w-5 text-red-500" />
        </button>
      </CardContent>
    </Card>
  );
}
