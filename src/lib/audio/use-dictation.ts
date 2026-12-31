"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { canRecord, startRecording, type Recorder } from "./recorder";
import { apiErrorKey } from "@/lib/api-error";

/** The microphone does not come and go while a page is open. */
const subscribeNever = () => () => {};

export interface Dictation {
  /** False on the server and on anything that cannot record; hide the button. */
  available: boolean;
  recording: boolean;
  transcribing: boolean;
  /** True while the button must not be pressed again. */
  busy: boolean;
  /** Seconds captured so far, for the counter on the button. */
  seconds: number;
  /** The i18n key of the last thing that went wrong, or null. */
  noteKey: string | null;
  clearNote(): void;
  /** Start recording, or stop and send what was recorded. */
  toggle(): Promise<void>;
}

/**
 * The microphone, in one place, because two screens now want it.
 *
 * It owns the recorder, the counter, the 90-second cap and the call to
 * `/api/ai/transcribe`. What to do with the words is the page's business, and
 * arrives through `onText` — including when the cap stops the recording by
 * itself, which is the case that would otherwise lose a minute and a half of
 * someone's voice.
 */
export function useDictation(onText: (text: string) => void | Promise<void>): Dictation {
  const available = useSyncExternalStore(subscribeNever, canRecord, () => false);
  const [recording, setRecording] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [noteKey, setNoteKey] = useState<string | null>(null);
  const recorder = useRef<Recorder | null>(null);

  // Kept in a ref so the recorder's limit callback, created once when
  // recording starts, still calls this render's handler.
  const handler = useRef(onText);
  useEffect(() => {
    handler.current = onText;
  });

  useEffect(() => {
    if (!recording) return;
    const tick = setInterval(() => setSeconds(recorder.current?.elapsed() ?? 0), 250);
    return () => clearInterval(tick);
  }, [recording]);

  // Leaving the page with the microphone open would keep the orange dot on.
  useEffect(() => () => recorder.current?.cancel(), []);

  async function finish(reachedLimit: boolean) {
    const open = recorder.current;
    if (!open) return;
    recorder.current = null;
    setRecording(false);

    const heard = open.finish();
    setNoteKey(reachedLimit ? "rest.dictate_limit" : null);

    if (!heard.audible) {
      setNoteKey("rest.dictate_silent");
      return;
    }

    setTranscribing(true);
    try {
      const form = new FormData();
      form.append("file", heard.blob, "speech.wav");
      const res = await fetch("/api/ai/transcribe", { method: "POST", body: form });
      if (!res.ok) {
        setNoteKey(apiErrorKey(await res.json()));
        return;
      }
      const { text } = (await res.json()) as { text: string };
      await handler.current(text);
    } finally {
      setTranscribing(false);
    }
  }

  async function toggle() {
    if (transcribing) return;
    if (recorder.current) return finish(false);

    setNoteKey(null);
    try {
      recorder.current = await startRecording(() => void finish(true));
      setSeconds(0);
      setRecording(true);
    } catch {
      // Denied, or no microphone here. Saying so is better than a button that
      // looks armed and hears nothing.
      setNoteKey("rest.dictate_denied");
    }
  }

  return {
    available,
    recording,
    transcribing,
    busy: recording || transcribing,
    seconds,
    noteKey,
    clearNote: () => setNoteKey(null),
    toggle,
  };
}
