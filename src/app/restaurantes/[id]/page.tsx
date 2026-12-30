"use client";

import { useState, useEffect, use } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ChevronLeft, Loader2, Trash2, ExternalLink, Check } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/lib/i18n-context";
import { apiErrorKey } from "@/lib/api-error";
import { VISITED, WANT_TO_GO, PRICE_RANGES, isValidRating } from "@/lib/restaurants/group";

interface Full {
  id: string; name: string; city: string | null; zone: string | null;
  cuisine: string | null; status: string; rating: number | null;
  favoriteDish: string | null; priceRange: string | null; address: string | null;
  mapsUrl: string | null; notes: string | null; lastVisitAt: string | null;
}

export default function RestaurantDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { t, lang } = useI18n();
  const router = useRouter();
  const [r, setR] = useState<Full | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const res = await fetch(`/api/restaurants/${id}`);
      if (cancelled) return;
      if (!res.ok) { setError(t(apiErrorKey(await res.json()))); setLoading(false); return; }
      setR(await res.json());
      setLoading(false);
    })();
    return () => { cancelled = true; };
  }, [id, t]);

  function set<K extends keyof Full>(key: K, value: Full[K]) {
    setR((prev) => (prev ? { ...prev, [key]: value } : prev));
    setSaved(false);
  }

  async function save() {
    if (!r) return;
    if (!r.name.trim()) { setError(t("api_error.name_required")); return; }
    if (!isValidRating(r.rating)) { setError(t("api_error.rating_out_of_range")); return; }
    setSaving(true);
    try {
      const res = await fetch(`/api/restaurants/${id}`, {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: r.name, city: r.city, zone: r.zone, cuisine: r.cuisine,
          status: r.status, rating: r.rating, favoriteDish: r.favoriteDish,
          priceRange: r.priceRange, address: r.address, mapsUrl: r.mapsUrl, notes: r.notes,
        }),
      });
      if (!res.ok) { setError(t(apiErrorKey(await res.json()))); return; }
      setR(await res.json());
      setError(null);
      setSaved(true);
    } finally {
      setSaving(false);
    }
  }

  async function remove() {
    if (!confirm(t("rest.delete_confirm"))) return;
    const res = await fetch(`/api/restaurants/${id}`, { method: "DELETE" });
    if (res.ok) router.push("/restaurantes");
    else setError(t(apiErrorKey(await res.json())));
  }

  if (loading) {
    return <div className="flex justify-center py-16"><Loader2 className="h-5 w-5 animate-spin text-zinc-400" /></div>;
  }
  if (!r) {
    return (
      <div className="mx-auto w-full max-w-xl px-4 py-6">
        <p className="rounded-lg bg-red-500/10 p-3 text-sm text-red-600 dark:text-red-400">{error}</p>
        <Button asChild variant="outline" className="mt-4"><Link href="/restaurantes">{t("rest.back")}</Link></Button>
      </div>
    );
  }

  const visited = r.status === VISITED;

  return (
    <div className="mx-auto w-full max-w-xl px-4 py-6 pb-24">
      <Link href="/restaurantes" className="mb-4 inline-flex items-center gap-1 text-sm text-zinc-500 hover:text-zinc-700 dark:text-zinc-400">
        <ChevronLeft className="h-4 w-4" />{t("rest.back")}
      </Link>

      <div className="space-y-4">
        <Field label={t("rest.name")}>
          <Input value={r.name} onChange={(e) => set("name", e.target.value)} className="text-base font-medium" />
        </Field>

        <Field label={t("rest.status")}>
          <div className="flex gap-2">
            <Toggle active={visited} onClick={() => set("status", VISITED)}>{t("rest.visited")}</Toggle>
            <Toggle active={!visited} onClick={() => set("status", WANT_TO_GO)}>{t("rest.want_to_go")}</Toggle>
          </div>
        </Field>

        {/* A score only means something once you have been. */}
        {visited && (
          <Field label={t("rest.rating")}>
            <Input type="number" min={1} max={10} step={0.5} inputMode="decimal"
              value={r.rating ?? ""} placeholder={t("rest.not_rated")}
              onChange={(e) => set("rating", e.target.value === "" ? null : Number(e.target.value))} />
          </Field>
        )}

        <div className="grid grid-cols-2 gap-3">
          <Field label={t("rest.city")}>
            <Input value={r.city ?? ""} onChange={(e) => set("city", e.target.value)} />
          </Field>
          <Field label={t("rest.zone")}>
            <Input value={r.zone ?? ""} onChange={(e) => set("zone", e.target.value)} />
          </Field>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <Field label={t("rest.cuisine")}>
            <Input value={r.cuisine ?? ""} onChange={(e) => set("cuisine", e.target.value)} />
          </Field>
          <Field label={t("rest.price")}>
            <div className="flex gap-2">
              {PRICE_RANGES.map((p) => (
                <Toggle key={p} active={r.priceRange === p}
                  onClick={() => set("priceRange", r.priceRange === p ? null : p)}>{p}</Toggle>
              ))}
            </div>
          </Field>
        </div>

        <Field label={t("rest.favorite_dish")}>
          <Input value={r.favoriteDish ?? ""} onChange={(e) => set("favoriteDish", e.target.value)} />
        </Field>

        <Field label={t("rest.maps_url")}>
          <div className="flex gap-2">
            <Input value={r.mapsUrl ?? ""} onChange={(e) => set("mapsUrl", e.target.value)} inputMode="url" />
            {r.mapsUrl && (
              <Button asChild variant="outline" size="icon" className="h-11 w-11 shrink-0">
                <a href={r.mapsUrl} target="_blank" rel="noopener noreferrer" aria-label={t("rest.open_maps")}>
                  <ExternalLink className="h-4 w-4" />
                </a>
              </Button>
            )}
          </div>
        </Field>

        <Field label={t("rest.address")}>
          <Input value={r.address ?? ""} onChange={(e) => set("address", e.target.value)} />
        </Field>

        <Field label={t("rest.notes")}>
          <textarea value={r.notes ?? ""} onChange={(e) => set("notes", e.target.value)}
            placeholder={t("rest.notes_hint")}
            className="w-full min-h-20 rounded-xl border border-line bg-surface p-3 text-sm placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-orange-400" />
        </Field>

        {r.lastVisitAt && (
          <p className="text-xs text-zinc-400">
            {t("rest.last_visit")}: {new Date(r.lastVisitAt).toLocaleDateString(lang === "en" ? "en-US" : "es-CO")}
          </p>
        )}

        {error && <p className="rounded-lg bg-red-500/10 p-3 text-sm text-red-600 dark:text-red-400">{error}</p>}

        <Button onClick={save} disabled={saving} className="w-full h-11">
          {saving ? <><Loader2 className="h-4 w-4 animate-spin" />{t("rest.saving")}</>
            : saved ? <><Check className="h-4 w-4" />{t("rest.saved")}</>
            : t("rest.save")}
        </Button>

        <Button onClick={remove} variant="outline" className="w-full h-11 text-red-600 dark:text-red-400">
          <Trash2 className="h-4 w-4" />{t("rest.delete")}
        </Button>
      </div>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-xs font-medium text-zinc-500 dark:text-zinc-400">{label}</span>
      {children}
    </label>
  );
}

function Toggle({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" onClick={onClick}
      className={`flex-1 rounded-lg border px-3 py-2.5 text-sm font-medium transition-colors ${
        active ? "border-orange-500 bg-orange-500 text-white"
                : "border-line bg-surface text-zinc-600 hover:bg-surface-2 dark:text-zinc-300"
      }`}>
      {children}
    </button>
  );
}
