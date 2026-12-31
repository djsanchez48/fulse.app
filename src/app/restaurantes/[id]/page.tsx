"use client";

import { useState, useEffect, useRef, useSyncExternalStore, use } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ChevronLeft, Loader2, Trash2, ExternalLink, Check, Sparkles, Mic, Square } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/lib/i18n-context";
import { apiErrorKey } from "@/lib/api-error";
import { VISITED, WANT_TO_GO, PRICE_RANGES, isValidRating } from "@/lib/restaurants/group";
import { applyCapture, FIELD_LABEL_KEY } from "@/lib/restaurants/capture";
import { mapsLinkFor } from "@/lib/restaurants/maps";
import { canRecord, startRecording, type Recorder } from "@/lib/audio/recorder";

interface Full {
  id: string; name: string; city: string | null; zone: string | null;
  cuisine: string | null; status: string; rating: number | null;
  favoriteDish: string | null; priceRange: string | null; address: string | null;
  mapsUrl: string | null; notes: string | null; lastVisitAt: string | null;
}

/** The microphone does not come and go while the page is open. */
const subscribeNever = () => () => {};

export default function RestaurantDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { t, lang } = useI18n();
  const router = useRouter();
  const [r, setR] = useState<Full | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [capture, setCapture] = useState("");
  const [capturing, setCapturing] = useState(false);
  const [captureNote, setCaptureNote] = useState<string | null>(null);
  const [recording, setRecording] = useState(false);
  const [recSeconds, setRecSeconds] = useState(0);
  const [transcribing, setTranscribing] = useState(false);
  const recorder = useRef<Recorder | null>(null);

  // Whether there is a microphone to offer is a question only the client can
  // answer, and the server renders `false` so the button is not there to flash
  // and disappear.
  const micAvailable = useSyncExternalStore(subscribeNever, canRecord, () => false);

  // The counter, and the promise that the microphone closes if this page goes
  // away while it is open.
  useEffect(() => {
    if (!recording) return;
    const tick = setInterval(() => setRecSeconds(recorder.current?.elapsed() ?? 0), 250);
    return () => clearInterval(tick);
  }, [recording]);

  useEffect(() => () => recorder.current?.cancel(), []);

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

  /**
   * One dictated sentence into the boxes. It saves nothing: it fills the form
   * and leaves Guardar to the person, and it never writes over a field that
   * already has something in it — what it decided to leave alone is listed.
   */
  async function runCapture(text: string = capture) {
    if (!r || !text.trim()) return;
    setCapturing(true);
    setCaptureNote(null);
    setError(null);
    try {
      const res = await fetch("/api/ai/parse-restaurant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: r.name, text }),
      });
      if (!res.ok) { setError(t(apiErrorKey(await res.json()))); return; }

      const { next, ignored, filled } = applyCapture(r, await res.json());
      setR(next);
      setSaved(false);

      if (filled.length === 0 && ignored.length === 0) {
        setCaptureNote(t("rest.capture_nothing"));
        return;
      }
      setCapture("");
      setCaptureNote(
        ignored.length === 0
          ? t("rest.capture_done")
          : `${t("rest.capture_kept")}: ${ignored.map((f) => t(FIELD_LABEL_KEY[f])).join(", ")}`,
      );
    } finally {
      setCapturing(false);
    }
  }

  /**
   * The microphone he asked for. Nothing is recognised in the browser — the
   * phone records, the server transcribes, and the words land in the box above
   * the fields so they can be read and fixed before they fill anything.
   */
  async function startMic() {
    if (recording || transcribing) return;
    setError(null);
    setCaptureNote(null);
    try {
      recorder.current = await startRecording(() => {
        setCaptureNote(t("rest.dictate_limit"));
        void stopMic();
      });
      setRecSeconds(0);
      setRecording(true);
    } catch {
      // Denied, or no microphone on this device. Saying so is better than a
      // button that looks armed and hears nothing.
      setCaptureNote(t("rest.dictate_denied"));
    }
  }

  async function stopMic() {
    const open = recorder.current;
    if (!open) return;
    recorder.current = null;
    setRecording(false);

    const heard = open.finish();
    if (!heard.audible) {
      setCaptureNote(t("rest.dictate_silent"));
      return;
    }

    setTranscribing(true);
    try {
      const form = new FormData();
      form.append("file", heard.blob, "speech.wav");
      const res = await fetch("/api/ai/transcribe", { method: "POST", body: form });
      if (!res.ok) { setError(t(apiErrorKey(await res.json()))); return; }

      const { text } = (await res.json()) as { text: string };
      // Added to what is already written rather than replacing it: dictating
      // twice is how you remember the thing you forgot.
      const merged = capture.trim() ? `${capture.trim()} ${text}` : text;
      setCapture(merged);
      await runCapture(merged);
    } finally {
      setTranscribing(false);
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
  const mapsLink = mapsLinkFor(r);

  return (
    <div className="mx-auto w-full max-w-xl px-4 py-6 pb-24">
      <Link href="/restaurantes" className="mb-4 inline-flex items-center gap-1 text-sm text-zinc-500 hover:text-zinc-700 dark:text-zinc-400">
        <ChevronLeft className="h-4 w-4" />{t("rest.back")}
      </Link>

      {/* Nine fields is a chore, and a chore is how a list dies. Say it once,
          out loud if you like — the keyboard's own microphone types in here —
          and the boxes below fill themselves. */}
      <div className="mb-5 rounded-2xl border border-line bg-surface p-3">
        <textarea
          value={capture}
          onChange={(e) => setCapture(e.target.value)}
          placeholder={t("rest.capture_hint")}
          className="w-full min-h-16 resize-none bg-transparent text-sm placeholder:text-zinc-400 focus:outline-none"
        />
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs text-zinc-400">
            {micAvailable ? t("rest.capture_note_mic") : t("rest.capture_note")}
          </span>
          <div className="flex shrink-0 items-center gap-2">
            {micAvailable && (
              <Button type="button" variant={recording ? "default" : "outline"}
                onClick={recording ? stopMic : startMic}
                disabled={capturing || transcribing}
                aria-label={recording ? t("rest.dictate_stop") : t("rest.dictate")}
                className={`h-9 shrink-0 text-xs ${recording ? "bg-red-600 text-white hover:bg-red-700" : ""}`}>
                {transcribing
                  ? <><Loader2 className="h-3.5 w-3.5 animate-spin" />{t("rest.dictate_working")}</>
                  : recording
                    ? <><Square className="h-3.5 w-3.5 fill-current" />{formatSeconds(recSeconds)}</>
                    : <Mic className="h-4 w-4" />}
              </Button>
            )}
            <Button type="button" variant="outline" onClick={() => runCapture()}
              disabled={!capture.trim() || capturing || recording || transcribing}
              className="h-9 shrink-0 text-xs">
              {capturing
                ? <><Loader2 className="h-3.5 w-3.5 animate-spin" />{t("rest.capture_working")}</>
                : <><Sparkles className="h-3.5 w-3.5" />{t("rest.capture_button")}</>}
            </Button>
          </div>
        </div>
      </div>

      {captureNote && (
        <p className="mb-4 rounded-lg bg-surface-2 p-3 text-xs text-zinc-500 dark:text-zinc-400">{captureNote}</p>
      )}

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

        <Field label={t("rest.address")}>
          <Input value={r.address ?? ""} onChange={(e) => set("address", e.target.value)} />
        </Field>

        {/* The address is enough to open the map — no key, no geocoder, no
            bill. The field below stays for a link of your own, which wins. */}
        <Field label={t("rest.maps_url")}>
          <div className="flex gap-2">
            <Input value={r.mapsUrl ?? ""} onChange={(e) => set("mapsUrl", e.target.value)}
              inputMode="url" placeholder={t("rest.maps_url_hint")} />
            {mapsLink && (
              <Button asChild variant="outline" size="icon" className="h-11 w-11 shrink-0">
                <a href={mapsLink} target="_blank" rel="noopener noreferrer" aria-label={t("rest.open_maps")}>
                  <ExternalLink className="h-4 w-4" />
                </a>
              </Button>
            )}
          </div>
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

/** 0:07, 1:34 — the counter on the microphone while it is open. */
function formatSeconds(total: number): string {
  const whole = Math.floor(total);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
}
