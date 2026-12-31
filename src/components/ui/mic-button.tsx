"use client";

import { Loader2, Mic, Square } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/lib/i18n-context";
import type { Dictation } from "@/lib/audio/use-dictation";

/** 0:07, 1:12 — the counter on the button while the microphone is open. */
export function formatSeconds(total: number): string {
  const whole = Math.floor(total);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
}

/**
 * The microphone, drawn the same on every screen that has one.
 *
 * Nothing is hidden behind a menu or a second tap: if it is on screen, one
 * press starts it and the next one sends it.
 */
export function MicButton({
  mic,
  size = "md",
  disabled = false,
}: {
  mic: Dictation;
  size?: "md" | "lg";
  disabled?: boolean;
}) {
  const { t } = useI18n();
  if (!mic.available) return null;

  const box = size === "lg" ? "h-11 min-w-11" : "h-9 min-w-9";

  return (
    <Button
      type="button"
      variant={mic.recording ? "default" : "outline"}
      onClick={() => void mic.toggle()}
      disabled={disabled || mic.transcribing}
      aria-label={mic.recording ? t("rest.dictate_stop") : t("rest.dictate")}
      className={`${box} shrink-0 gap-1.5 px-3 text-xs ${
        mic.recording ? "animate-pulse bg-red-600 text-white hover:bg-red-700" : ""
      }`}
    >
      {mic.transcribing ? (
        <Loader2 className="h-4 w-4 animate-spin" />
      ) : mic.recording ? (
        <>
          <Square className="h-3.5 w-3.5 fill-current" />
          {formatSeconds(mic.seconds)}
        </>
      ) : (
        <Mic className="h-4 w-4" />
      )}
    </Button>
  );
}
