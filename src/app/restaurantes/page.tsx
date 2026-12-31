"use client";

import { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { Search, Plus, Loader2, Star, MapPin, Share2 } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/lib/i18n-context";
import { apiErrorKey } from "@/lib/api-error";
import {
  groupByCityAndZone, applyFilters, cuisinesIn,
  VISITED, WANT_TO_GO, NO_ZONE,
  type Restaurant,
} from "@/lib/restaurants/group";
import { whereLine } from "@/lib/restaurants/maps";
import { looksLikeASentence, fieldsForCreate, summaryOf, type NewPlace } from "@/lib/restaurants/quick-add";
import { cityShareText } from "@/lib/restaurants/share-list";
import { useDictation } from "@/lib/audio/use-dictation";
import { MicButton } from "@/components/ui/mic-button";

export default function RestaurantsPage() {
  const { t } = useI18n();
  const [restaurants, setRestaurants] = useState<Restaurant[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<string | null>(null);
  const [cuisine, setCuisine] = useState<string | null>(null);
  const [newName, setNewName] = useState("");
  const [adding, setAdding] = useState(false);
  const [added, setAdded] = useState<{ id: string; summary: string } | null>(null);
  const [shareMsg, setShareMsg] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/restaurants");
      if (!res.ok) { setError(t(apiErrorKey(await res.json()))); return; }
      setRestaurants(await res.json());
      setError(null);
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => { void load(); }, [load]);

  async function add(e: React.FormEvent) {
    e.preventDefault();
    await create(newName);
  }

  /**
   * One line in, one place out.
   *
   * A name is created as a name: instant, and it costs nothing. A sentence —
   * dictated, or typed with commas in it — is split into the fields first, so
   * the address, the zone and what to order are there from the start instead
   * of waiting for someone to open the place and type them.
   */
  async function create(raw: string) {
    const text = raw.trim();
    if (!text || adding) return;

    setAdding(true);
    setError(null);
    setAdded(null);
    try {
      let fields: NewPlace | { name: string } = { name: text };

      if (looksLikeASentence(text)) {
        const read = await fetch("/api/ai/parse-new-restaurant", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text }),
        });
        if (!read.ok) { setError(t(apiErrorKey(await read.json()))); return; }

        const parsed = fieldsForCreate(await read.json());
        // No name heard: the sentence stays in the box so it can be fixed
        // rather than becoming a place nobody recognises.
        if (!parsed) { setNewName(text); setError(t("api_error.place_name_not_heard")); return; }
        fields = parsed;
      }

      const res = await fetch("/api/restaurants", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(fields),
      });
      if (!res.ok) { setError(t(apiErrorKey(await res.json()))); return; }

      const created = await res.json();
      setNewName("");
      setAdded({ id: created.id, summary: summaryOf(created) });
      await load();
    } finally {
      setAdding(false);
    }
  }

  // Declared after `create`, because that is what the microphone feeds.
  const mic = useDictation((heard) => create(heard));

  /**
   * One city's list as text, for someone who does not have the app.
   *
   * The share sheet when the phone has one, the clipboard when it does not.
   */
  async function shareCity(city: string | null, places: Restaurant[]) {
    const text = cityShareText(city, places, {
      heading: t("rest.share_heading"),
      headingNoCity: t("rest.title"),
      visited: t("rest.visited"),
      wantToGo: t("rest.want_to_go"),
      dish: t("rest.share_dish"),
    });
    if (!text) return;

    setShareMsg(null);
    if (typeof navigator !== "undefined" && navigator.share) {
      try {
        await navigator.share({ text });
        return;
      } catch (e) {
        // Dismissing the native sheet is not an error.
        if (e instanceof DOMException && e.name === "AbortError") return;
      }
    }
    try {
      await navigator.clipboard.writeText(text);
      setShareMsg(t("rest.share_copied"));
    } catch {
      setShareMsg(t("rest.share_failed"));
    }
  }

  /** The way back out of a place that was created from something misheard. */
  async function undo(id: string) {
    setAdded(null);
    await fetch(`/api/restaurants/${id}`, { method: "DELETE" });
    await load();
  }

  const filtered = applyFilters(restaurants, { status, cuisine, search });
  const groups = groupByCityAndZone(filtered);
  const cuisines = cuisinesIn(restaurants);

  return (
    <div className="mx-auto w-full max-w-xl px-4 py-6 pb-24">
      <h1 className="mb-1 text-title font-bold tracking-tight">{t("rest.title")}</h1>
      <p className="mb-5 text-sm text-zinc-500 dark:text-zinc-400">{t("rest.subtitle")}</p>

      {/* The microphone lives here, on the list, not one tap inside a place:
          adding a restaurant has to be the cheapest thing in the app. Say it
          all out loud, or type a name — both end in the same list. */}
      <form onSubmit={add} className="mb-3 flex gap-2">
        <Input placeholder={t("rest.add_placeholder")} value={newName}
          onChange={(e) => setNewName(e.target.value)} className="text-sm"
          disabled={mic.busy} />
        <MicButton mic={mic} size="lg" disabled={adding} />
        <Button type="submit" size="icon" disabled={!newName.trim() || adding || mic.busy}
          className="shrink-0 h-11 w-11">
          {adding ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
        </Button>
      </form>

      {mic.available && (
        <p className="mb-4 text-xs text-zinc-400">{t("rest.add_dictate_hint")}</p>
      )}

      {mic.noteKey && (
        <p className="mb-4 rounded-lg bg-surface-2 p-3 text-xs text-zinc-500 dark:text-zinc-400">
          {t(mic.noteKey)}
        </p>
      )}

      {shareMsg && (
        <p className="mb-4 rounded-lg bg-surface-2 p-3 text-xs text-zinc-500 dark:text-zinc-400">{shareMsg}</p>
      )}

      {added && (
        <div className="mb-4 flex items-center justify-between gap-3 rounded-lg bg-surface-2 p-3">
          <span className="min-w-0 flex-1 truncate text-xs text-zinc-600 dark:text-zinc-300">
            {added.summary}
          </span>
          <button type="button" onClick={() => undo(added.id)}
            className="shrink-0 text-xs font-medium text-orange-600 hover:underline dark:text-orange-500">
            {t("rest.undo")}
          </button>
        </div>
      )}

      {error && (
        <p className="mb-4 rounded-lg bg-red-500/10 p-3 text-sm text-red-600 dark:text-red-400">{error}</p>
      )}

      {restaurants.length > 0 && (
        <div className="mb-5 space-y-3">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
            <Input placeholder={t("rest.search")} value={search}
              onChange={(e) => setSearch(e.target.value)} className="pl-9" />
          </div>
          <div className="flex flex-wrap gap-2">
            <Chip active={status === null} onClick={() => setStatus(null)}>{t("rest.all")}</Chip>
            <Chip active={status === VISITED} onClick={() => setStatus(VISITED)}>{t("rest.visited")}</Chip>
            <Chip active={status === WANT_TO_GO} onClick={() => setStatus(WANT_TO_GO)}>{t("rest.want_to_go")}</Chip>
            {cuisines.map((c) => (
              <Chip key={c} active={cuisine === c} onClick={() => setCuisine(cuisine === c ? null : c)}>{c}</Chip>
            ))}
          </div>
        </div>
      )}

      {loading ? (
        <div className="flex justify-center py-10"><Loader2 className="h-5 w-5 animate-spin text-zinc-400" /></div>
      ) : restaurants.length === 0 ? (
        <div className="rounded-2xl border border-line bg-surface p-6 text-center">
          <p className="text-sm font-medium">{t("rest.empty")}</p>
          <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">{t("rest.empty_hint")}</p>
        </div>
      ) : groups.length === 0 ? (
        <p className="py-8 text-center text-sm text-zinc-500 dark:text-zinc-400">{t("rest.empty_filtered")}</p>
      ) : (
        <div className="space-y-6">
          {groups.map((city) => (
            <section key={city.city || "__sin__"}>
              <div className="mb-2 flex items-center justify-between gap-2">
                <h2 className="text-xs font-semibold uppercase tracking-wide text-zinc-500 dark:text-zinc-400">
                  {city.city || t("rest.no_city")}
                </h2>
                {/* Sharing is by city because that is the question being
                    asked: where do we eat in Bogota tonight? */}
                <button type="button" aria-label={t("rest.share_city")}
                  onClick={() => shareCity(city.city, city.zones.flatMap((z) => z.restaurants))}
                  className="flex shrink-0 items-center gap-1 rounded-full px-2 py-1 text-xs text-zinc-400 hover:bg-surface-2 hover:text-zinc-600 dark:hover:text-zinc-300">
                  <Share2 className="h-3.5 w-3.5" />
                  {t("rest.share_city")}
                </button>
              </div>
              <div className="space-y-4">
                {city.zones.map((zone) => (
                  <div key={zone.zone || "__sin__"}>
                    {(zone.zone !== NO_ZONE || city.zones.length > 1) && (
                      <h3 className="mb-1.5 text-xs text-zinc-400">{zone.zone || t("rest.no_zone")}</h3>
                    )}
                    <ul className="space-y-1.5">
                      {zone.restaurants.map((r) => <Row key={r.id} r={r} t={t} />)}
                    </ul>
                  </div>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}

function Row({ r, t }: { r: Restaurant; t: (k: string) => string }) {
  const visited = r.status === VISITED;
  const where = whereLine(r);
  return (
    <li>
      <Link href={`/restaurantes/${r.id}`}
        className="flex items-center gap-3 rounded-xl border border-line bg-surface px-3 py-3 hover:bg-surface-2">
        <span className="flex w-10 shrink-0 items-center gap-0.5 text-sm font-semibold">
          {visited && r.rating !== null ? (
            <><Star className="h-3.5 w-3.5 text-orange-500" />{r.rating}</>
          ) : (
            <MapPin className="h-4 w-4 text-zinc-400" />
          )}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-medium">{r.name}</span>
          <span className="block truncate text-xs text-zinc-500 dark:text-zinc-400">
            {[r.cuisine, r.priceRange, visited ? t("rest.visited") : t("rest.want_to_go")]
              .filter(Boolean).join(" · ")}
          </span>
          {/* Where it is. The list is read to decide where to go out, and the
              line above only ever answered what there is to eat. */}
          {where && (
            <span className="mt-0.5 flex items-center gap-1 text-xs text-zinc-400">
              <MapPin className="h-3 w-3 shrink-0" />
              <span className="truncate">{where}</span>
            </span>
          )}
        </span>
      </Link>
    </li>
  );
}

function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" onClick={onClick}
      className={`rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${
        active
          ? "border-orange-500 bg-orange-500 text-white"
          : "border-line bg-surface text-zinc-600 hover:bg-surface-2 dark:text-zinc-300"
      }`}>
      {children}
    </button>
  );
}
