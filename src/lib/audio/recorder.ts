"use client";

import {
  MAX_RECORDING_SECONDS,
  TARGET_SAMPLE_RATE,
  concatChunks,
  downsample,
  encodeWav,
  isAudible,
} from "./wav";

export interface Recording {
  /** A 16 kHz mono 16-bit WAV, which is one of the two things DeepSeek accepts. */
  blob: Blob;
  seconds: number;
  /** False when the microphone was open but heard nothing worth paying for. */
  audible: boolean;
}

export interface Recorder {
  /** Stop, free the microphone, and hand back the file. */
  finish(): Recording;
  /** Stop and throw the audio away. */
  cancel(): void;
  /** Seconds captured so far. */
  elapsed(): number;
}

type AudioContextCtor = new () => AudioContext;

function audioContextCtor(): AudioContextCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as {
    AudioContext?: AudioContextCtor;
    webkitAudioContext?: AudioContextCtor;
  };
  return w.AudioContext ?? w.webkitAudioContext ?? null;
}

/**
 * Whether this browser can record at all. When it cannot, the page hides the
 * microphone instead of offering a button that fails — which is the mistake the
 * Web Speech API made for us.
 */
export function canRecord(): boolean {
  return (
    typeof navigator !== "undefined" &&
    !!navigator.mediaDevices?.getUserMedia &&
    audioContextCtor() !== null
  );
}

/**
 * Open the microphone and start keeping the raw samples.
 *
 * Must be called straight from a tap: iOS only lets an `AudioContext` start
 * inside a gesture, and the tap on the system's own "Allow" sheet does not
 * count as one.
 *
 * `ScriptProcessorNode` is deprecated in favour of `AudioWorklet`, and is used
 * anyway: the worklet needs its own module file fetched at runtime, which means
 * a second thing that can fail offline inside an installed app, and Safari has
 * supported this node for years. If it ever goes, the replacement is local.
 */
export async function startRecording(onLimit?: () => void): Promise<Recorder> {
  const Ctor = audioContextCtor();
  if (!Ctor) throw new Error("no_audio_context");

  const context = new Ctor();
  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true },
    });
  } catch (error) {
    void context.close();
    throw error;
  }

  await context.resume();

  const source = context.createMediaStreamSource(stream);
  const processor = context.createScriptProcessor(4096, 1, 1);

  // Safari only runs the processor when it leads somewhere, so it leads to a
  // gain of zero: connected to the speakers directly, the person hears
  // themselves half a beat late, which is unbearable to talk through.
  const mute = context.createGain();
  mute.gain.value = 0;

  const chunks: Float32Array[] = [];
  let samples = 0;
  const maxSamples = MAX_RECORDING_SECONDS * context.sampleRate;
  let capped = false;

  processor.onaudioprocess = (event) => {
    if (capped) return;
    const input = event.inputBuffer.getChannelData(0);
    const room = maxSamples - samples;
    if (room <= 0) return;
    const take = input.length <= room ? input.length : room;
    chunks.push(new Float32Array(input.subarray(0, take)));
    samples += take;
    if (samples >= maxSamples) {
      capped = true;
      onLimit?.();
    }
  };

  source.connect(processor);
  processor.connect(mute);
  mute.connect(context.destination);

  const release = () => {
    processor.onaudioprocess = null;
    try {
      source.disconnect();
      processor.disconnect();
      mute.disconnect();
    } catch {
      // Already torn down; nothing to do.
    }
    // The tracks are what keeps the orange dot on. Stop them first.
    for (const track of stream.getTracks()) track.stop();
    void context.close();
  };

  return {
    elapsed: () => samples / context.sampleRate,
    cancel: () => {
      chunks.length = 0;
      release();
    },
    finish: () => {
      const seconds = samples / context.sampleRate;
      const raw = concatChunks(chunks);
      const rate = context.sampleRate;
      release();
      const resampled = downsample(raw, rate, TARGET_SAMPLE_RATE);
      return {
        blob: new Blob([encodeWav(resampled, TARGET_SAMPLE_RATE)], { type: "audio/wav" }),
        seconds,
        audible: isAudible(resampled),
      };
    },
  };
}
