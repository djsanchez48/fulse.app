"use client";

import { useState, useEffect } from "react";
import { Search, Sparkles, Settings } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { RecipeListItem } from "@/components/recipes/RecipeListItem";
import { CollectionSheet } from "@/components/recipes/CollectionSheet";
import { CollectionDropdown } from "@/components/recipes/CollectionGrid";
import { CollectionManager } from "@/components/recipes/CollectionManager";
import { useI18n } from "@/lib/i18n-context";
import { buildRequestKey, isListLoading } from "@/lib/recipes/list-state";
import { TAP_TARGET_CLASS } from "@/lib/layout/touch";
import Link from "next/link";

interface Collection { id: string; name: string; emoji: string | null; _count: { recipes: number }; }
interface RecipeItem {
  id: string; title: string; description: string | null;
  prepTimeMinutes: number | null; cookTimeMinutes: number | null;
  tags: string[]; shareToken?: string | null;
  collections: { collection: { id: string; name: string; emoji: string | null } }[];
}

export default function RecipesPage() {
  const { t } = useI18n();
  const [activeCollection, setActiveCollection] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [timeFilter, setTimeFilter] = useState<string | null>(null);
  // Bumped by handlers that need the list refetched without changing a filter.
  const [reloadToken, setReloadToken] = useState(0);
  const [recipes, setRecipes] = useState<RecipeItem[]>([]);
  // The spinner is DERIVED: it is loading while what is on screen does not match
  // the current filters. It used to be a flag the handlers turned on and the
  // effect turned off, and that could stick: picking the collection that was
  // ALREADY active turned the flag on, but React discarded the filter's setState
  // for being the same value, so the effect never re-ran and the spinner kept
  // going forever. Derived cannot do that.
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [bookmarkOpen, setBookmarkOpen] = useState(false);
  const [bookmarkRecipe, setBookmarkRecipe] = useState<{ id: string; collectionIds: string[] } | null>(null);
  const [showManager, setShowManager] = useState(false);

  const requestKey = buildRequestKey({ search, timeFilter, activeCollection, reloadToken });
  const loading = isListLoading(loadedKey, requestKey);

  const TIME_FILTERS = [
    { label: t("recipes.time_15"), value: "15" },
    { label: t("recipes.time_30"), value: "30" },
    { label: t("recipes.time_60"), value: "60" },
  ];

  // The fetch lives inside the effect, in an async IIFE: a setState reached
  // synchronously from an effect body triggers a cascading render
  // (react-hooks/set-state-in-effect). The cancelled flag also drops a slow
  // response once the filters moved on, which used to let an old result
  // overwrite a newer one.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const params = new URLSearchParams();
      if (search) params.set("search", search);
      if (timeFilter) params.set("maxTime", timeFilter);
      if (activeCollection) params.set("collection", activeCollection);
      try {
        const res = await fetch(`/api/recipes?${params.toString()}`);
        if (cancelled) return;
        if (res.ok) {
          setRecipes(await res.json());
          setLoadFailed(false);
        } else {
          setLoadFailed(true);
        }
      } catch {
        // The network or the server went down. Without this the promise stayed
        // rejected and the spinner never stopped: the "never loads" case on the
        // phone.
        if (!cancelled) setLoadFailed(true);
      } finally {
        // Marks THIS request as settled, whether it went well or not. A cancelled
        // one is left alone: there is a newer one in flight that will mark its own.
        if (!cancelled) setLoadedKey(requestKey);
      }
    })();
    return () => { cancelled = true; };
  }, [search, timeFilter, activeCollection, reloadToken, requestKey]);

  async function handleBookmarkSave(collectionIds: string[]) {
    if (!bookmarkRecipe) return;
    await fetch(`/api/recipes/${bookmarkRecipe.id}`, {
      method: "PATCH", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ collectionIds }),
    });
    setBookmarkOpen(false);
    setReloadToken((n) => n + 1);
  }

  return (
    <div className="mx-auto w-full max-w-xl px-4 py-6 pb-24">
      <h1 className="mb-5 text-title font-bold tracking-tight">{t("recipes.title")}</h1>
      <div className="mb-4 space-y-3">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
          <Input placeholder={t("recipes.search")} value={search} onChange={(e) => setSearch(e.target.value)} className="pl-9" />
        </div>

        <div className="flex gap-2">
          <div className="flex-1">
            <CollectionDropdown activeId={activeCollection} onSelect={setActiveCollection} />
          </div>
          <Button variant="outline" size="icon" onClick={() => setShowManager(!showManager)} className="shrink-0">
            <Settings className={`h-4 w-4 ${showManager ? "text-orange-500" : ""}`} />
          </Button>
        </div>

        {showManager && (
          <div className="mb-4">
            <h3 className="mb-2 text-sm font-semibold text-zinc-700 dark:text-zinc-300">Gestionar listas</h3>
            <CollectionManager />
          </div>
        )}

        <div className="flex gap-2">
          {TIME_FILTERS.map((tf) => (
            <button key={tf.value} onClick={() => setTimeFilter(timeFilter === tf.value ? null : tf.value)} className={`rounded-full px-3 py-1.5 text-xs font-medium transition-colors ${timeFilter === tf.value ? "bg-orange-100 text-orange-700 dark:bg-orange-500/15 dark:text-orange-300" : "bg-surface-2 text-zinc-500 hover:bg-line dark:text-zinc-400"}`}>{tf.label}</button>
          ))}
        </div>
      </div>
      {loading ? (
        <div className="space-y-3">{[1, 2, 3].map((i) => <div key={i} className="h-28 animate-pulse rounded-2xl bg-surface-2" />)}</div>
      ) : loadFailed ? (
        <div className="py-12 text-center">
          <p className="mb-3 text-zinc-500 dark:text-zinc-400">{t("recipes.load_error")}</p>
          <Button variant="outline" size="sm" onClick={() => setReloadToken((n) => n + 1)}>{t("recipes.retry")}</Button>
        </div>
      ) : recipes.length === 0 ? (
        <div className="py-12 text-center">
          <p className="mb-2 text-zinc-500 dark:text-zinc-400">{search || activeCollection || timeFilter ? t("recipes.empty_with_filters") : t("recipes.empty_no_filters")}</p>
          {!search && !activeCollection && !timeFilter && (
            <Button variant="outline" size="sm" asChild><Link href="/"><Sparkles className="h-4 w-4" />{t("recipes.create_first")}</Link></Button>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {recipes.map((recipe) => (
            <div key={recipe.id} className="relative group">
              <RecipeListItem recipe={recipe} />
              <button onClick={(e) => { e.preventDefault(); e.stopPropagation(); setBookmarkRecipe({ id: recipe.id, collectionIds: recipe.collections.map((rc) => rc.collection.id) }); setBookmarkOpen(true); }}
                className={`absolute right-1 top-1 ${TAP_TARGET_CLASS} rounded-full text-zinc-400 transition-colors hover:bg-orange-100 hover:text-orange-500 dark:hover:bg-orange-900/30`}>
                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5"><path d="m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16z" /></svg>
              </button>
            </div>
          ))}
        </div>
      )}
      {bookmarkRecipe && bookmarkOpen && <CollectionSheet open onClose={() => setBookmarkOpen(false)} selected={bookmarkRecipe.collectionIds} onSave={handleBookmarkSave} />}
    </div>
  );
}
