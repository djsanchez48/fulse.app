"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { Sparkles, Loader2, SendHorizontal, FileText, AlertTriangle, Camera, Refrigerator } from "lucide-react";
import { Button } from "@/components/ui/button";
import { RecipeCard } from "@/components/recipes/RecipeCard";
import { CollectionSheet } from "@/components/recipes/CollectionSheet";
import { DraftCard } from "@/components/recipes/DraftCard";
import { SCROLL_ANCHOR_CLASS, scrollBehaviorFor } from "@/lib/layout/app-shell";
import { InlineRecipeEditor } from "@/components/recipes/InlineRecipeEditor";
import Link from "next/link";
import { useI18n } from "@/lib/i18n-context";
import type { GeneratedRecipe, ParsedRecipeResult } from "@/types/schemas";
import { Chip } from "@/components/ui/chip";
import { buildSaveRequest } from "@/lib/recipes/save";
import { apiErrorKey } from "@/lib/api-error";

interface DraftItem {
  id: string; prompt: string; recipeJson: GeneratedRecipe; createdAt: string;
}

interface Message { role: "user" | "assistant"; content: string; }

type Mode = "generate" | "import";

export default function Home() {
  const { t } = useI18n();
  const [mode, setMode] = useState<Mode>("generate");

  const [prompt, setPrompt] = useState("");
  const [loading, setLoading] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [recipe, setRecipe] = useState<GeneratedRecipe | null>(null);
  const [draftId, setDraftId] = useState<string | null>(null);
  const [adjustment, setAdjustment] = useState("");
  const [error, setError] = useState("");

  const [importText, setImportText] = useState("");
  const [parseResult, setParseResult] = useState<ParsedRecipeResult | null>(null);
  const [source, setSource] = useState<"ai" | "imported">("ai");
  const [ocrLoading, setOcrLoading] = useState(false);
  const [editing, setEditing] = useState(false);
  const [profileHint, setProfileHint] = useState<{ type: string; value: string } | null>(null);

  const [drafts, setDrafts] = useState<DraftItem[]>([]);
  // The drafts strip only existed once the data was there, so between the phone
  // hydrating and /api/drafts answering (~0.5-1 s) there was NOTHING on screen and
  // then it appeared out of nowhere. This reserves the space and shows it coming.
  const [draftsLoading, setDraftsLoading] = useState(true);
  const recipeTop = useRef<HTMLDivElement>(null);
  // Bumped when a draft is opened. The move cannot happen in the handler: there
  // the recipe is not in the DOM yet, because setRecipe is what renders it.
  const [draftOpened, setDraftOpened] = useState(0);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  // Id of the recipe already saved in this chat thread. While it exists, saving
  // updates that recipe instead of creating another one: adjusting is editing.
  // Without this, every adjustment followed by Save created a new recipe (the
  // two Beef Borgonon).
  const [savedRecipeId, setSavedRecipeId] = useState<string | null>(null);
  const [justUpdated, setJustUpdated] = useState(false);

  const loadDrafts = useCallback(async () => {
    const res = await fetch("/api/drafts");
    if (res.ok) setDrafts(await res.json());
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/drafts");
        if (!cancelled && res.ok) setDrafts(await res.json());
      } catch {
        // With no network there are no drafts to show, but the skeleton has to
        // stop either way: otherwise it keeps pulsing forever.
      } finally {
        if (!cancelled) setDraftsLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  // Opening a draft renders the recipe above the list you tapped from, so
  // without this you stay looking at the list and nothing seems to happen.
  useEffect(() => {
    if (draftOpened === 0) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    recipeTop.current?.scrollIntoView({ behavior: scrollBehaviorFor(reduced), block: "start" });
  }, [draftOpened]);

  async function handleGenerate(e?: React.FormEvent) {
    if (e) e.preventDefault();
    const content = prompt.trim();
    if (!content && !adjustment.trim()) return;
    setError(""); setLoading(true);

    const isAdjustment = adjustment.trim().length > 0;
    const newMessages: Message[] = isAdjustment
      ? [...messages, { role: "user", content: adjustment.trim() }]
      : [...messages, { role: "user", content }];

    try {
      const res = await fetch("/api/ai/generate", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: newMessages }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(t(apiErrorKey(data)));
      setRecipe(data); setDraftId(data.draftId); setSource("ai");
      setMessages(newMessages); setAdjustment(""); setPrompt(""); setSaved(false);
      setJustUpdated(false);
      // An adjustment is still the same recipe; a brand-new request is not.
      if (!isAdjustment) setSavedRecipeId(null);
      if (data.profileHints?.[0]) {
        const hint = data.profileHints[0];
        const evidence = (hint.evidence ?? "").toLowerCase();
        if (hint.type === "possible_allergy" && !/(alerg|no puedo|me hace mal|intoleran|me cae mal)/i.test(evidence)) {
          // Skip allergy hints that the user didn't explicitly mention
        } else {
          fetch(`/api/profile`).then(r => r.json()).then(p => {
            const rejected = p.rejectedHints ?? [];
            if (!rejected.includes(`${hint.type}:${hint.value}`)) setProfileHint(hint);
          });
        }
      }
      loadDrafts();
    } catch (err) {
      setError(err instanceof Error ? err.message : t("create.error"));
    } finally { setLoading(false); }
  }

  async function handleAdjust(e: React.FormEvent) {
    e.preventDefault();
    if (!adjustment.trim()) return;
    await handleGenerate();
  }

  async function handleImport(e: React.FormEvent) {
    e.preventDefault();
    if (!importText.trim()) return;
    setError(""); setParseResult(null); setLoading(true); setRecipe(null);

    try {
      const res = await fetch("/api/ai/parse-recipe", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: importText }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(t(apiErrorKey(data)));

      setParseResult(data);
      if (data.isRecipe && data.recipe) {
        setRecipe(data.recipe as GeneratedRecipe);
        setSource("imported");
        setDraftId(null);
        setSaved(false);
        setSavedRecipeId(null);
        setJustUpdated(false);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : t("create.import_error"));
    } finally { setLoading(false); }
  }

  async function handleOCR(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(""); setParseResult(null); setOcrLoading(true); setRecipe(null);

    try {
      const reader = new FileReader();
      const base64 = await new Promise<string>((resolve) => {
        reader.onload = () => resolve((reader.result as string).split(",")[1]);
        reader.readAsDataURL(file);
      });

      const res = await fetch("/api/ai/ocr-recipe", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ image: base64 }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(t(apiErrorKey(data)));

      setParseResult(data);
      if (data.isRecipe && data.recipe) {
        setRecipe(data.recipe as GeneratedRecipe);
        setSource("imported");
        setDraftId(null);
        setSaved(false);
        setSavedRecipeId(null);
        setJustUpdated(false);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : t("create.scan_error"));
    } finally { setOcrLoading(false); }
  }

  async function handleSaveHint(type: string, value: string) {
    const field = type === "disliked_ingredient" ? "dislikedIngredients"
      : type === "loved_ingredient" ? "lovedIngredients"
      : type === "equipment" ? "equipment"
      : "allergies";
    const res = await fetch("/api/profile", { method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ [field]: [value] }),
    });
    if (res.ok) { setProfileHint(null); }
  }

  async function rejectHint(type: string, value: string) {
    const key = `${type}:${value}`;
    await fetch("/api/profile", { method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ rejectedHints: [key] }),
    });
    setProfileHint(null);
  }

  async function handleSave(collectionIds: string[]) {
    if (!recipe) return;
    setSaving(true);
    const saveRequest = buildSaveRequest({
      recipe, savedRecipeId, collectionIds, source, draftId,
    });
    const isUpdate = saveRequest.method === "PATCH";
    const res = await fetch(saveRequest.url, {
      method: saveRequest.method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(saveRequest.body),
    });
    if (res.ok) {
      setSaved(true);
      setJustUpdated(isUpdate);
      if (!isUpdate) {
        const saved = await res.json().catch(() => null);
        if (saved?.id) setSavedRecipeId(saved.id as string);
      }
      setDraftId(null);
      loadDrafts();
      if (source === "imported") {
        setImportText("");
        setRecipe(null);
        setSavedRecipeId(null);
        setParseResult(null);
        setEditing(false);
        setSource("ai");
      }
    }
    setSaving(false);
  }

  return (
    <div className="mx-auto w-full max-w-xl px-4 py-6 pb-24">
      <h1 className="mb-1 text-title font-bold tracking-tight">{t("create.title")}</h1>
      <p className="mb-5 text-sm text-zinc-500 dark:text-zinc-400">{t("create.subtitle")}</p>

      <div className="mb-5 flex rounded-full bg-surface-2 p-1">
        <button
          onClick={() => setMode("generate")}
          className={`flex-1 rounded-full px-3 py-2 text-sm font-medium transition-colors ${ mode ==="generate" ? "bg-surface text-foreground shadow-card" : "text-zinc-500"
          }`}
        >
          <Sparkles className="mr-1 inline h-3.5 w-3.5" />
          {t("import.tab_generate")}
        </button>
        <button
          onClick={() => setMode("import")}
          className={`flex-1 rounded-full px-3 py-2 text-sm font-medium transition-colors ${ mode ==="import" ? "bg-surface text-foreground shadow-card" : "text-zinc-500"
          }`}
        >
          <FileText className="mr-1 inline h-3.5 w-3.5" />
          {t("import.tab_import")}
        </button>
      </div>

      {mode === "generate" ? (
        <>
          <form onSubmit={handleGenerate} className="space-y-3 mb-6">
            <textarea value={prompt} onChange={(e) => setPrompt(e.target.value)}
              onKeyDown={(e) => { if ((e.metaKey || e.ctrlKey) && e.key === "Enter") { e.preventDefault(); handleGenerate(); } }}
              placeholder={t("create.placeholder")}
              className="w-full min-h-28 rounded-2xl border border-line bg-surface p-4 text-sm leading-relaxed placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-orange-400" />
            <Button type="submit" disabled={loading || !prompt.trim()} className="w-full h-11">
              {loading ? <><Loader2 className="h-4 w-4 animate-spin" />{t("create.generating")}</> : <><Sparkles className="h-4 w-4" />{t("create.generate")}</>}
            </Button>
            {/* The fridge used to be a tab of its own. It is an action, not a
                place, so it belongs next to the other way of starting a
                recipe. See docs/HU-restaurantes.md. */}
            <Button asChild type="button" variant="outline" className="w-full h-11">
              <Link href="/pantry">
                <Refrigerator className="h-4 w-4" />
                {t("create.pantry_button")}
              </Link>
            </Button>
          </form>
        </>
      ) : (
        <form onSubmit={handleImport} className="space-y-3 mb-6">
          <textarea value={importText} onChange={(e) => setImportText(e.target.value)}
            onKeyDown={(e) => { if ((e.metaKey || e.ctrlKey) && e.key === "Enter") { e.preventDefault(); handleImport(e); } }}
            placeholder={t("import.placeholder")}
            className="w-full min-h-36 rounded-2xl border border-line bg-surface p-4 text-sm leading-relaxed placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-orange-400" />
          <div className="flex gap-2">
            <Button type="submit" disabled={loading || !importText.trim()} className="flex-1 h-11">
              {loading ? <><Loader2 className="h-4 w-4 animate-spin" />{t("import.parsing")}</> : <><FileText className="h-4 w-4" />{t("import.parse")}</>}
            </Button>
            <label className="inline-flex h-11 cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-line bg-surface px-4 text-sm font-medium text-zinc-700 shadow-sm hover:bg-surface-2 dark:text-zinc-300">
              {ocrLoading ? <><Loader2 className="h-4 w-4 animate-spin" />{t("import.scanning_photo")}</> : <><Camera className="h-4 w-4" />{t("import.scan_photo")}</>}
              <input type="file" accept="image/*" capture="environment" onChange={handleOCR} className="hidden" />
            </label>
          </div>
          <p className="text-xs text-zinc-400 dark:text-zinc-500">{t("import.ocr_hint")}</p>
        </form>
      )}

      {error && (
        <div className="mb-6 rounded-2xl border border-red-200 bg-red-50 p-3 text-sm text-red-600 dark:border-red-800 dark:bg-red-950 dark:text-red-400">{error}</div>
      )}

      {parseResult && !parseResult.isRecipe && !error && (
        <div className="mb-6 rounded-2xl border border-amber-200 bg-amber-50 p-4 dark:border-amber-800 dark:bg-amber-950">
          <p className="text-sm font-medium text-amber-800 dark:text-amber-300">{t("import.not_recipe")}</p>
          {parseResult.warnings.length > 0 && (
            <ul className="mt-2 space-y-1 text-xs text-amber-700 dark:text-amber-400">
              {parseResult.warnings.map((w, i) => <li key={i}>• {w}</li>)}
            </ul>
          )}
          <Button variant="outline" size="sm" className="mt-3" onClick={() => { setParseResult(null); setRecipe(null); }}>
            Intentar de nuevo
          </Button>
        </div>
      )}

      {recipe && (
        <div ref={recipeTop} className={`mb-6 space-y-4 ${SCROLL_ANCHOR_CLASS}`}>
          {parseResult?.warnings && parseResult.warnings.length > 0 && (
            <div className="flex items-start gap-2 rounded-2xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-700 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-400">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <ul className="space-y-0.5">
                {parseResult.warnings.map((w, i) => <li key={i}>{w}</li>)}
              </ul>
            </div>
          )}

          {parseResult?.confidence === "low" && (
            <div className="flex items-center gap-2 rounded-2xl border border-amber-200 bg-amber-50 p-2 text-xs text-amber-700 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-400">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
              {t("import.confidence_low")}
            </div>
          )}

          {source === "imported" && (
            <div className="flex items-center gap-2">
              <Chip variant="status">
                {t("import.badge")}
              </Chip>
              <button
                onClick={() => setEditing(!editing)}
                className="rounded-full bg-surface-2 px-2.5 py-0.5 text-xs font-medium text-zinc-600 transition-colors hover:bg-line dark:text-zinc-300"
              >
                {editing ? "Cancelar" : t("import.edit")}
              </button>
            </div>
          )}

          {editing && recipe ? (
            <InlineRecipeEditor
              recipe={recipe}
              onSave={(edited) => { setRecipe(edited); setEditing(false); }}
              onCancel={() => setEditing(false)}
              t={t}
            />
          ) : (
            <RecipeCard recipe={recipe} onSave={() => setSheetOpen(true)} saving={saving} />
          )}

          {profileHint && (
            <div className="flex items-center gap-2 rounded-2xl bg-blue-50 px-3 py-2.5 text-sm dark:bg-blue-900/20">
              <span className="text-blue-700 dark:text-blue-300">
                {t(
                  profileHint.type === "possible_allergy" ? "hint.allergy_question"
                  : profileHint.type === "disliked_ingredient" ? "hint.disliked_question"
                  : profileHint.type === "loved_ingredient" ? "hint.loved_question"
                  : "hint.has_question",
                  { value: profileHint.value },
                )}
              </span>
              <button onClick={() => profileHint.type === "possible_allergy"
                ? confirm(t("hint.allergy_confirm", { value: profileHint.value })) && handleSaveHint("allergies", profileHint.value)
                : handleSaveHint(profileHint.type, profileHint.value)
              } className="ml-auto rounded-full bg-blue-100 px-2.5 py-0.5 text-xs font-medium text-blue-700 hover:bg-blue-200 dark:bg-blue-800 dark:text-blue-300">
                Sí, guardar
              </button>
              <button onClick={() => rejectHint(profileHint.type, profileHint.value)} className="text-xs text-zinc-400 hover:text-zinc-600 dark:text-zinc-500">
                No
              </button>
            </div>
          )}

          {saved && <p className="text-center text-sm text-green-600 dark:text-green-400">{t(justUpdated ? "create.updated" : "create.saved")}</p>}

          {mode === "generate" && !saved && (
            <form onSubmit={handleAdjust} className="flex gap-2">
              <input type="text" value={adjustment} onChange={(e) => setAdjustment(e.target.value)}
                onKeyDown={(e) => { if ((e.metaKey || e.ctrlKey) && e.key === "Enter") { e.preventDefault(); handleAdjust(e); } }}
                placeholder={t("create.adjust_placeholder")}
                className="flex-1 rounded-lg border border-line bg-surface px-3 py-2 text-sm placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-orange-400" />
              <Button type="submit" size="sm" disabled={loading || !adjustment.trim()} className="shrink-0">
                {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <SendHorizontal className="h-4 w-4" />}
              </Button>
            </form>
          )}
        </div>
      )}

      {draftsLoading && (
        <section className="mt-8">
          <h2 className="mb-3 text-base font-semibold tracking-tight">{t("create.recent")}</h2>
          <div className="space-y-2">
            {[1, 2, 3].map((i) => <div key={i} className="h-14 animate-pulse rounded-xl bg-surface-2" />)}
          </div>
        </section>
      )}

      {!draftsLoading && drafts.length > 0 && (
        <section className="mt-8">
          <h2 className="mb-3 text-base font-semibold tracking-tight">{t("create.recent")}</h2>
          <div className="space-y-2">
            {drafts.map((draft) => (
              <DraftCard key={draft.id} draft={draft}
                onView={(r) => { setDraftOpened((n) => n + 1); setRecipe(r); setDraftId(null); setMessages([]); setSaved(true); setSavedRecipeId(null); setJustUpdated(false); setError(""); setParseResult(null); }}
                onSave={(r) => { setRecipe(r); setSource("ai"); setSheetOpen(true); }}
                onDelete={(id) => setDrafts((p) => p.filter((d) => d.id !== id))} />
            ))}
          </div>
        </section>
      )}

      {sheetOpen && <CollectionSheet open onClose={() => setSheetOpen(false)} selected={[]} onSave={handleSave} />}
    </div>
  );
}
