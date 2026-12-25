"use client";

import { useState, useEffect, useCallback, use } from "react";
import { useRouter } from "next/navigation";
import { Clock, Minus, Plus, Trash2, ChefHat, Pencil, Share, Bookmark, Link as LinkIcon, Loader2, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { CollectionSheet } from "@/components/recipes/CollectionSheet";
import { InlineRecipeEditor } from "@/components/recipes/InlineRecipeEditor";
import { useI18n } from "@/lib/i18n-context";
import { apiErrorKey } from "@/lib/api-error";
import { formatScaledQuantity } from "@/lib/recipes/share";
import type { RecipeDiff, RecipeComparable } from "@/lib/recipes/diff";
import type { GeneratedRecipe } from "@/types/schemas";
import { Chip } from "@/components/ui/chip";

interface IngredientDetail {
  ingredientId: string; quantity: number | null; unit: string | null;
  quantityText: string | null; note: string | null;
  ingredient: { id: string; name: string };
}

interface RecipeDetail {
  id: string; title: string; description: string | null; steps: string[];
  prepTimeMinutes: number | null; cookTimeMinutes: number | null;
  servings: number | null; tags: string[]; ingredients: IngredientDetail[];
  collections: { collection: { id: string; name: string; emoji: string | null } }[];
  cookedCount: number; lastCookedAt: string | null;
  shareToken: string | null;
  caloriesPerServing: number | null; proteinG: number | null;
  carbsG: number | null; fatG: number | null;
  nutriBadges: string[]; nutriAnalyzedAt: string | null;
}

export default function RecipeDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const router = useRouter();
  const { t } = useI18n();

  const [recipe, setRecipe] = useState<RecipeDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [servings, setServings] = useState(2);
  const [checked, setChecked] = useState<Set<string>>(new Set());
  const [sheetOpen, setSheetOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [cooking, setCooking] = useState(false);
  const [cookCount, setCookCount] = useState(0);
  const [editing, setEditing] = useState(false);
  const [saveState, setSaveState] = useState<"idle" | "saving" | "error">("idle");
  const [shareMsg, setShareMsg] = useState("");
  const [shareUrlState, setShareUrlState] = useState<string | null>(null);
  const [sharing, setSharing] = useState(false);
  const [confirmShare, setConfirmShare] = useState(false);
  const [aiPrompt, setAiPrompt] = useState("");
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState("");
  const [aiDiff, setAiDiff] = useState<RecipeDiff | null>(null);
  const [aiProposal, setAiProposal] = useState<RecipeComparable | null>(null);
  const [aiShared, setAiShared] = useState(false);
  const [nutriLoading, setNutriLoading] = useState(false);
  const [nutriError, setNutriError] = useState(false);

  useEffect(() => {
    fetch(`/api/recipes/${id}`).then((r) => r.json()).then((data) => {
      setRecipe(data); setServings(data.servings ?? 2); setCookCount(data.cookedCount ?? 0);
      setShareUrlState(data.shareToken ? `${window.location.origin}/r/${data.shareToken}` : null);
      setLoading(false);
    });
  }, [id]);

  useEffect(() => {
    let wakeLock: WakeLockSentinel | null = null;
    async function requestWakeLock() {
      try { if ("wakeLock" in navigator) wakeLock = await navigator.wakeLock.request("screen"); } catch {}
    }
    requestWakeLock();
    return () => { if (wakeLock) wakeLock.release().catch(() => {}); };
  }, []);

  const factor = recipe?.servings ? servings / recipe.servings : 1;

  // The same function that builds the share text: if they diverge, what gets
  // shared stops matching what the user sees on screen.
  function formatQuantity(ing: IngredientDetail): string {
    return formatScaledQuantity(ing, factor);
  }

  function toggleCheck(ingredientId: string) {
    setChecked((prev) => { const next = new Set(prev); if (next.has(ingredientId)) next.delete(ingredientId); else next.add(ingredientId); return next; });
  }

  const handleSaveCollections = useCallback(async (collectionIds: string[]) => {
    if (!recipe) return;
    await fetch(`/api/recipes/${recipe.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ collectionIds }) });
    const res = await fetch(`/api/recipes/${recipe.id}`);
    if (res.ok) setRecipe(await res.json());
  }, [recipe]);

  async function handleDelete() {
    if (!recipe) return;
    setDeleting(true);
    await fetch(`/api/recipes/${recipe.id}`, { method: "DELETE" });
    router.push("/recipes");
  }

  function toEditable(r: RecipeDetail): GeneratedRecipe {
    return {
      title: r.title,
      description: r.description ?? "",
      prepTimeMinutes: r.prepTimeMinutes ?? 0,
      cookTimeMinutes: r.cookTimeMinutes ?? 0,
      servings: r.servings ?? 2,
      tags: r.tags ?? [],
      steps: r.steps,
      ingredients: r.ingredients.map((ri) => ({
        name: ri.ingredient.name,
        quantity: ri.quantity,
        unit: ri.unit,
        quantityText: ri.quantityText,
        note: ri.note,
      })),
    };
  }

  async function handleEditSave(edited: GeneratedRecipe) {
    setSaveState("saving");
    const res = await fetch(`/api/recipes/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: edited.title,
        description: edited.description || null,
        steps: edited.steps,
        prepTimeMinutes: edited.prepTimeMinutes,
        cookTimeMinutes: edited.cookTimeMinutes,
        servings: edited.servings,
        tags: edited.tags,
        ingredients: edited.ingredients,
      }),
    });

    if (!res.ok) {
      setSaveState("error");
      return;
    }

    const updated: RecipeDetail = await res.json();
    setRecipe(updated);
    setServings(updated.servings ?? 2);
    setChecked(new Set());
    setEditing(false);
    setSaveState("idle");
  }

  async function requestAiAdjustment() {
    if (!recipe || !aiPrompt.trim()) return;
    setAiLoading(true); setAiError(""); setAiDiff(null); setAiProposal(null);
    try {
      const res = await fetch(`/api/recipes/${recipe.id}/adjust`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ instruction: aiPrompt }),
      });
      const data = await res.json();
      if (!res.ok) { setAiError(t(apiErrorKey(data))); return; }
      setAiDiff(data.diff);
      setAiProposal(data.propuesta);
      setAiShared(!!data.shared);
    } catch {
      setAiError(t("ai_edit.error"));
    } finally {
      setAiLoading(false);
    }
  }

  // Applying reuses the existing PATCH: the AI endpoint only proposes.
  async function applyAiAdjustment() {
    if (!aiProposal) return;
    await handleEditSave({
      title: aiProposal.title,
      description: aiProposal.description ?? "",
      prepTimeMinutes: aiProposal.prepTimeMinutes ?? 0,
      cookTimeMinutes: aiProposal.cookTimeMinutes ?? 0,
      servings: aiProposal.servings ?? 2,
      tags: aiProposal.tags,
      steps: aiProposal.steps,
      ingredients: aiProposal.ingredients.map((i) => ({
        name: i.name, quantity: i.quantity, unit: i.unit,
        quantityText: i.quantityText, note: i.note,
      })),
    } as GeneratedRecipe);
    discardAiAdjustment();
  }

  function discardAiAdjustment() {
    setAiDiff(null); setAiProposal(null); setAiPrompt(""); setAiError("");
  }

  /** Comparte el link. Asume que ya existe o acaba de crearse. */
  async function compartirUrl(url: string) {
    setShareMsg("");
    if (!recipe) return;

    if (typeof navigator !== "undefined" && navigator.share) {
      try {
        await navigator.share({ title: recipe.title, url });
        return;
      } catch (e) {
        // Dismissing the native sheet is not an error.
        if (e instanceof DOMException && e.name === "AbortError") return;
      }
    }

    try {
      await navigator.clipboard.writeText(url);
      setShareMsg(t("share.copied"));
    } catch {
      setShareMsg(t("share.failed"));
    }
  }

  async function crearLink(): Promise<string | null> {
    if (!recipe) return null;
    setSharing(true);
    try {
      const res = await fetch(`/api/recipes/${recipe.id}/share`, { method: "POST" });
      if (!res.ok) { setShareMsg(t("share.failed")); return null; }
      const data = await res.json();
      setShareUrlState(data.url);
      return data.url as string;
    } finally {
      setSharing(false);
    }
  }

  // Sharing IS publishing: if there is no link yet, ask for explicit
  // confirmation once per recipe. Asking on every share would turn it into
  // noise the user clicks through.
  async function handleShare() {
    if (shareUrlState) { await compartirUrl(shareUrlState); return; }
    setConfirmShare(true);
  }

  async function confirmarYCompartir() {
    setConfirmShare(false);
    const url = await crearLink();
    if (url) await compartirUrl(url);
  }

  async function revocarLink() {
    if (!recipe) return;
    setSharing(true);
    try {
      const res = await fetch(`/api/recipes/${recipe.id}/share`, { method: "DELETE" });
      if (res.ok) { setShareUrlState(null); setShareMsg(t("share.revoked")); }
      else setShareMsg(t("share.failed"));
    } finally {
      setSharing(false);
    }
  }

  async function handleCook() {
    if (!recipe) return;
    setCooking(true);
    const res = await fetch(`/api/recipes/${recipe.id}/cook`, { method: "POST" });
    if (res.ok) {
      const data = await res.json();
      setCookCount(data.cookedCount);
    }
    setCooking(false);
  }

  /**
   * Nutrition is computed ONLY when the user asks for it, not when the recipe is
   * generated: David's decision, to avoid spending tokens on the macros of
   * recipes he will never look at. The /analyze route caches via nutriAnalyzedAt,
   * so coming back does not charge again.
   */
  async function handleAnalyze(force = false) {
    if (!recipe) return;
    setNutriLoading(true);
    setNutriError(false);
    try {
      const res = await fetch(`/api/recipes/${recipe.id}/analyze`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ force }),
      });
      if (!res.ok) throw new Error("analyze");
      const d = await res.json();
      setRecipe((r) => r && ({
        ...r,
        caloriesPerServing: d.caloriesPerServing ?? null,
        proteinG: d.proteinG ?? null,
        carbsG: d.carbsG ?? null,
        fatG: d.fatG ?? null,
        nutriBadges: d.nutriBadges ?? [],
        nutriAnalyzedAt: new Date().toISOString(),
      }));
    } catch {
      setNutriError(true);
    } finally {
      setNutriLoading(false);
    }
  }

  if (loading) return <div className="mx-auto w-full max-w-xl px-4 py-6 pb-24"><div className="space-y-3">{[1, 2, 3, 4].map((i) => <div key={i} className="h-20 animate-pulse rounded-2xl bg-surface-2" />)}</div></div>;
  if (!recipe) return <div className="mx-auto w-full max-w-xl px-4 py-6 pb-24 text-center"><p className="text-zinc-500">{t("detail.not_found")}</p></div>;

  const totalTime = (recipe.prepTimeMinutes ?? 0) + (recipe.cookTimeMinutes ?? 0);

  if (editing) {
    return (
      <div className="mx-auto w-full max-w-xl px-4 py-6 pb-24">
        <InlineRecipeEditor
          recipe={toEditable(recipe)}
          onSave={handleEditSave}
          onCancel={() => { setEditing(false); setSaveState("idle"); }}
          t={t}
        />
        {/* La colección se cambia desde acá: es parte de editar la receta.
            Antes solo existía el botón de marcador de la vista normal, que esta
            rama nunca alcanza porque retorna antes. */}
        <div className="mt-4 rounded-2xl border border-line p-3">
          <div className="mb-2 flex items-center gap-1.5">
            <Bookmark className="h-3.5 w-3.5 text-orange-500" />
            <span className="text-sm font-medium">{t("detail.collections")}</span>
          </div>
          <div className="mb-2.5 flex flex-wrap gap-1.5">
            {recipe.collections.length === 0 ? (
              <span className="text-xs text-zinc-500 dark:text-zinc-400">{t("detail.no_collections")}</span>
            ) : (
              recipe.collections.map((rc) => (
                <span key={rc.collection.id} className="rounded-full bg-surface-2 px-2.5 py-1 text-xs text-zinc-600 dark:text-zinc-300">
                  {rc.collection.emoji} {rc.collection.name}
                </span>
              ))
            )}
          </div>
          <Button variant="outline" onClick={() => setSheetOpen(true)} className="w-full text-sm">
            {t("detail.change_collections")}
          </Button>
        </div>

        {/* Ajuste con IA: segunda forma de editar, misma puerta de entrada. */}
        <div className="mt-4 rounded-2xl border border-line p-3">
          <div className="mb-2 flex items-center gap-1.5">
            <Sparkles className="h-3.5 w-3.5 text-orange-500" />
            <span className="text-sm font-medium">{t("ai_edit.title")}</span>
          </div>

          {!aiDiff && (
            <>
              <div className="flex gap-2">
                <Input value={aiPrompt} onChange={(e) => setAiPrompt(e.target.value)}
                  placeholder={t("ai_edit.placeholder")} disabled={aiLoading}
                  onKeyDown={(e) => { if (e.key === "Enter") requestAiAdjustment(); }} />
                <Button size="sm" onClick={requestAiAdjustment} disabled={aiLoading || !aiPrompt.trim()}>
                  {aiLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : t("ai_edit.cta")}
                </Button>
              </div>
              <p className="mt-1.5 text-[11px] text-zinc-400 dark:text-zinc-500">{t("ai_edit.hint")}</p>
            </>
          )}

          {aiError && <p className="mt-2 text-xs text-red-500">{aiError}</p>}

          {/* The diff: nothing is ever saved without the user seeing it first. */}
          {aiDiff && (
            <div className="space-y-3 text-xs">
              {aiShared && (
                <p className="rounded-2xl bg-orange-50 p-2.5 text-orange-700 dark:bg-orange-950/30 dark:text-orange-400">
                  {t("ai_edit.shared_warning")}
                </p>
              )}

              {aiDiff.unchanged && <p className="text-zinc-500">{t("ai_edit.no_changes")}</p>}

              {aiDiff.fields.length > 0 && (
                <div>
                  <p className="mb-1 font-medium">{t("ai_edit.fields")}</p>
                  {aiDiff.fields.map((c) => (
                    <p key={c.field} className="text-zinc-600 dark:text-zinc-400">
                      {t(c.field)}: <span className="line-through opacity-60">{c.before}</span> → <span className="text-zinc-900 dark:text-zinc-100">{c.after}</span>
                    </p>
                  ))}
                </div>
              )}

              {aiDiff.ingredients.length > 0 && (
                <div>
                  <p className="mb-1 font-medium">{t("ai_edit.ingredients")}</p>
                  {aiDiff.ingredients.map((i, k) => (
                    <p key={k} className="text-zinc-600 dark:text-zinc-400">
                      {i.type === "added" && <span className="text-green-600 dark:text-green-400">+ {i.name} ({i.after})</span>}
                      {i.type === "removed" && <span className="text-red-600 dark:text-red-400">− {i.name}</span>}
                      {i.type === "modified" && <>{i.name}: <span className="line-through opacity-60">{i.before}</span> → <span className="text-zinc-900 dark:text-zinc-100">{i.after}</span></>}
                    </p>
                  ))}
                </div>
              )}

              {aiDiff.steps.length > 0 && (
                <div>
                  <p className="mb-1 font-medium">{t("ai_edit.steps")}</p>
                  {aiDiff.steps.map((p, k) => (
                    <div key={k} className="mb-1.5 text-zinc-600 dark:text-zinc-400">
                      <span className="font-medium">#{p.number} </span>
                      {p.type === "added" && <span className="text-green-600 dark:text-green-400">+ {p.after}</span>}
                      {p.type === "removed" && <span className="text-red-600 dark:text-red-400 line-through">{p.before}</span>}
                      {p.type === "modified" && (
                        <><span className="block line-through opacity-60">{p.before}</span><span className="block text-zinc-900 dark:text-zinc-100">{p.after}</span></>
                      )}
                    </div>
                  ))}
                </div>
              )}

              <div className="flex gap-2 pt-1">
                <Button size="sm" className="flex-1" onClick={applyAiAdjustment} disabled={aiDiff.unchanged || saveState === "saving"}>
                  {t("ai_edit.apply")}
                </Button>
                <Button size="sm" variant="outline" onClick={discardAiAdjustment}>{t("ai_edit.discard")}</Button>
              </div>
            </div>
          )}
        </div>

        <p className="mt-3 text-xs text-zinc-500 dark:text-zinc-400">{t("edit.nutrition_reset")}</p>
        {saveState === "saving" && <p className="mt-2 text-xs text-zinc-400">{t("edit.saving")}</p>}
        {saveState === "error" && <p className="mt-2 text-xs text-red-500">{t("edit.error")}</p>}
        {sheetOpen && <CollectionSheet open onClose={() => setSheetOpen(false)} selected={recipe.collections.map((rc) => rc.collection.id)} onSave={handleSaveCollections} />}
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-xl px-4 py-6 pb-24">
      <h1 className="text-title font-bold leading-tight tracking-tight">{recipe.title}</h1>
      {recipe.description && <p className="mt-1 text-zinc-500 dark:text-zinc-400">{recipe.description}</p>}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        {recipe.tags?.map((tag) => <Chip key={tag} variant="accent">{tag}</Chip>)}
        {totalTime > 0 && <Chip variant="neutral"><Clock className="h-3 w-3" /> {totalTime} {t("card.minutes")}</Chip>}
        {recipe.collections.map((rc) => <span key={rc.collection.id} className="text-xs text-zinc-400 dark:text-zinc-500">{rc.collection.emoji} {rc.collection.name}</span>)}
      </div>

      {recipe.servings && (
        <>
          <div className="mt-6 flex items-center justify-center gap-4">
            <button onClick={() => setServings((s) => Math.max(1, s - 1))} disabled={servings <= 1} className="rounded-full border border-zinc-300 p-2 disabled:opacity-30 hover:bg-surface-2 dark:border-zinc-600 dark:hover:bg-zinc-800"><Minus className="h-4 w-4" /></button>
            <span className="text-lg font-semibold tabular-nums">{servings} {servings === 1 ? t("detail.portion") : t("detail.portions")}</span>
            <button onClick={() => setServings((s) => s + 1)} className="rounded-full border border-zinc-300 p-2 hover:bg-surface-2 dark:border-zinc-600 dark:hover:bg-zinc-800"><Plus className="h-4 w-4" /></button>
          </div>
          <div className="mt-4 flex justify-center">
            <Button variant="outline" size="sm" onClick={handleCook} disabled={cooking} className="gap-1.5">
              <ChefHat className="h-4 w-4" />
              {t("recipe.cooked_this")}{cookCount > 0 ? ` (${cookCount})` : ""}
            </Button>
          </div>
        </>
      )}

      <div className="mt-6">
        <h2 className="mb-3 text-base font-semibold">{t("detail.ingredients")}</h2>
        <ul className="space-y-2">
          {recipe.ingredients.map((ing) => {
            const quantity = formatQuantity(ing);
            const isChecked = checked.has(ing.ingredientId);
            return (
              <li key={ing.ingredientId} className="flex items-start gap-3">
                <button onClick={() => toggleCheck(ing.ingredientId)} className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded border ${isChecked ? "border-orange-500 bg-orange-500 text-white" : "border-zinc-300 dark:border-zinc-600"}`}>
                  {isChecked && <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" className="h-3 w-3"><path d="M20 6 9 17l-5-5" /></svg>}
                </button>
                <span className={`text-sm ${isChecked ? "line-through text-zinc-300 dark:text-zinc-600" : "text-zinc-700 dark:text-zinc-300"}`}>
                  {quantity && <span className="font-medium">{quantity} </span>}{quantity ? `de ` : ""}{ing.ingredient.name}{ing.note && <span className="text-zinc-400 dark:text-zinc-500"> ({ing.note})</span>}
                </span>
              </li>
            );
          })}
        </ul>
      </div>

      <div className="mt-6">
        <h2 className="mb-3 text-base font-semibold">{t("detail.preparation")}</h2>
        <ol className="space-y-4">
          {recipe.steps.map((step, i) => (
            <li key={i} className="flex gap-3">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-orange-100 text-sm font-bold text-orange-600 dark:bg-orange-900 dark:text-orange-400">{i + 1}</span>
              <span className="pt-0.5 text-lg leading-relaxed text-zinc-700 dark:text-zinc-300">{step}</span>
            </li>
          ))}
        </ol>
      </div>

      <div className="mt-8">
        <h2 className="mb-3 text-base font-semibold">{t("nutrition.title")}</h2>
        {recipe.nutriAnalyzedAt && recipe.caloriesPerServing !== null ? (
          <div className="rounded-2xl bg-surface p-5 shadow-card">
            <dl className="space-y-1.5 text-sm">
              <div className="flex justify-between"><dt>🔥 {t("nutrition.calories")}</dt><dd className="font-medium tabular-nums">{recipe.caloriesPerServing} kcal</dd></div>
              <div className="flex justify-between"><dt>🥩 {t("nutrition.protein")}</dt><dd className="font-medium tabular-nums">{recipe.proteinG} g</dd></div>
              <div className="flex justify-between"><dt>🍞 {t("nutrition.carbs")}</dt><dd className="font-medium tabular-nums">{recipe.carbsG} g</dd></div>
              <div className="flex justify-between"><dt>🥑 {t("nutrition.fat")}</dt><dd className="font-medium tabular-nums">{recipe.fatG} g</dd></div>
            </dl>
            {recipe.nutriBadges.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-2">
                {recipe.nutriBadges.map((b) => <Chip key={b} variant="neutral">{b.replace(/_/g, " ")}</Chip>)}
              </div>
            )}
            <p className="mt-3 text-xs text-zinc-500 dark:text-zinc-400">{t("nutrition.disclaimer")}</p>
            <Button variant="ghost" size="sm" onClick={() => handleAnalyze(true)} disabled={nutriLoading} className="mt-2">
              {nutriLoading ? t("nutrition.calculating") : t("nutrition.recalculate")}
            </Button>
          </div>
        ) : (
          <Button variant="outline" size="sm" onClick={() => handleAnalyze(false)} disabled={nutriLoading}>
            {nutriLoading ? t("nutrition.calculating") : t("nutrition.calculate")}
          </Button>
        )}
        {nutriError && <p className="mt-2 text-xs text-red-500">{t("nutrition.error")}</p>}
      </div>

      <div className="mt-8 flex gap-3">
        <Button variant="outline" onClick={() => setSheetOpen(true)} aria-label={t("detail.save")} title={t("detail.save")} className="flex-1">
          <Bookmark className="h-4 w-4" />
        </Button>
        <Button variant="outline" onClick={() => setEditing(true)} aria-label={t("detail.edit")} title={t("detail.edit")} className="flex-1">
          <Pencil className="h-4 w-4" />
        </Button>
        <Button variant="outline" onClick={handleShare} disabled={sharing} aria-label={t("detail.share")} title={t("detail.share")} className="flex-1">
          <Share className="h-4 w-4" />
        </Button>
        <Button variant="outline" onClick={() => { if (confirm(t("detail.delete_confirm"))) handleDelete(); }} disabled={deleting} aria-label={t("detail.delete")} title={t("detail.delete")} className="flex-1">
          <Trash2 className="h-4 w-4" />
        </Button>
      </div>
      {shareMsg && <p className="mt-2 text-center text-xs text-zinc-500 dark:text-zinc-400">{shareMsg}</p>}

      {/* Confirmacion la primera vez: compartir esta receta la hace publica. */}
      {confirmShare && (
        <div className="mt-4 rounded-2xl border border-orange-200 bg-orange-50/60 p-4 dark:border-orange-900/50 dark:bg-orange-950/20">
          <p className="text-sm font-medium">{t("share.confirm_title")}</p>
          <p className="mt-1 text-xs text-zinc-600 dark:text-zinc-400">{t("share.confirm_body")}</p>
          <div className="mt-3 flex gap-2">
            <Button size="sm" onClick={confirmarYCompartir} disabled={sharing} className="flex-1">
              {sharing ? <Loader2 className="h-4 w-4 animate-spin" /> : t("share.confirm_cta")}
            </Button>
            <Button size="sm" variant="outline" onClick={() => setConfirmShare(false)}>
              {t("share.cancel")}
            </Button>
          </div>
        </div>
      )}

      {/* Active link: see it, copy it, revoke it. Without this, revoking would be
          a feature that exists but cannot be reached. */}
      {shareUrlState && !confirmShare && (
        <div className="mt-4 rounded-2xl border border-line p-3">
          <div className="flex items-center gap-2">
            <LinkIcon className="h-3.5 w-3.5 shrink-0 text-zinc-400" />
            <span className="truncate text-xs text-zinc-500 dark:text-zinc-400">{shareUrlState}</span>
          </div>
          <p className="mt-1.5 text-[11px] text-zinc-400 dark:text-zinc-500">{t("share.public_notice")}</p>
          <div className="mt-2 flex gap-2">
            <Button size="sm" variant="outline" className="flex-1 text-xs"
              onClick={async () => { await navigator.clipboard.writeText(shareUrlState); setShareMsg(t("share.copied")); }}>
              {t("share.copy")}
            </Button>
            <Button size="sm" variant="outline" className="flex-1 text-xs" onClick={crearLink} disabled={sharing}>
              {t("share.regenerate")}
            </Button>
            <Button size="sm" variant="outline" className="flex-1 text-xs text-red-600 dark:text-red-400"
              onClick={revocarLink} disabled={sharing}>
              {t("share.revoke")}
            </Button>
          </div>
        </div>
      )}

      {recipe && sheetOpen && <CollectionSheet open onClose={() => setSheetOpen(false)} selected={recipe.collections.map((rc) => rc.collection.id)} onSave={handleSaveCollections} />}
    </div>
  );
}
