import { describe, it, expect } from "vitest";
import {
  BYTES_PER_SECOND,
  MAX_RECORDING_SECONDS,
  TARGET_SAMPLE_RATE,
  concatChunks,
  downsample,
  encodeWav,
  isAudible,
} from "@/lib/audio/wav";

const ascii = (view: DataView, at: number, length: number) =>
  Array.from({ length }, (_, i) => String.fromCharCode(view.getUint8(at + i))).join("");

describe("concatChunks", () => {
  it("joins the buffers in the order they arrived", () => {
    const out = concatChunks([new Float32Array([0.1, 0.2]), new Float32Array([0.3])]);
    expect(Array.from(out)).toEqual([
      Math.fround(0.1), Math.fround(0.2), Math.fround(0.3),
    ]);
  });

  it("returns an empty buffer when nothing was recorded", () => {
    expect(concatChunks([]).length).toBe(0);
  });
});

describe("downsample", () => {
  it("shortens 48 kHz to a third of its length at 16 kHz", () => {
    const input = new Float32Array(48000).fill(0.5);
    expect(downsample(input, 48000, 16000).length).toBe(16000);
  });

  it("keeps a steady signal steady instead of shifting its level", () => {
    const out = downsample(new Float32Array(900).fill(0.25), 45000, 15000);
    for (const sample of out) expect(sample).toBeCloseTo(0.25, 5);
  });

  it("averages the samples it merges rather than keeping only the first", () => {
    // Two samples per output: picking the first would answer 1, 1, 1.
    const out = downsample(new Float32Array([1, 0, 1, 0, 1, 0]), 32000, 16000);
    expect(Array.from(out)).toEqual([0.5, 0.5, 0.5]);
  });

  it("leaves the audio alone when it is already at or below the target rate", () => {
    const input = new Float32Array([0.1, 0.2]);
    expect(downsample(input, 16000, 16000)).toBe(input);
    expect(downsample(input, 8000, 16000)).toBe(input);
  });

  it("returns nothing when the rate makes no sense", () => {
    expect(downsample(new Float32Array([1, 2]), 0).length).toBe(0);
  });
});

describe("encodeWav", () => {
  it("writes a RIFF/WAVE header DeepSeek can read: mono, 16-bit, 16 kHz", () => {
    const view = new DataView(encodeWav(new Float32Array(100)));
    expect(ascii(view, 0, 4)).toBe("RIFF");
    expect(ascii(view, 8, 4)).toBe("WAVE");
    expect(ascii(view, 12, 4)).toBe("fmt ");
    expect(ascii(view, 36, 4)).toBe("data");
    expect(view.getUint16(20, true)).toBe(1); // uncompressed PCM
    expect(view.getUint16(22, true)).toBe(1); // mono
    expect(view.getUint32(24, true)).toBe(TARGET_SAMPLE_RATE);
    expect(view.getUint16(34, true)).toBe(16); // bits per sample
  });

  it("declares the two sizes in the header as the real byte counts", () => {
    const buffer = encodeWav(new Float32Array(100));
    const view = new DataView(buffer);
    expect(buffer.byteLength).toBe(44 + 200);
    expect(view.getUint32(4, true)).toBe(buffer.byteLength - 8);
    expect(view.getUint32(40, true)).toBe(200);
  });

  it("clamps a sample that is louder than full scale instead of wrapping it", () => {
    // 1.4 scaled without clamping overflows to a negative number, which is a
    // click loud enough to swallow the word beside it.
    const view = new DataView(encodeWav(new Float32Array([1.4, -1.4])));
    expect(view.getInt16(44, true)).toBe(32767);
    expect(view.getInt16(46, true)).toBe(-32768);
  });

  it("keeps silence silent", () => {
    const view = new DataView(encodeWav(new Float32Array([0, 0])));
    expect(view.getInt16(44, true)).toBe(0);
    expect(view.getInt16(46, true)).toBe(0);
  });
});

describe("isAudible", () => {
  it("says no to an empty recording", () => {
    expect(isAudible(new Float32Array(0))).toBe(false);
  });

  it("says no to a microphone that was open but heard nothing", () => {
    expect(isAudible(new Float32Array(16000).fill(0.0005))).toBe(false);
  });

  it("says yes to speech", () => {
    const speech = Float32Array.from({ length: 16000 }, (_, i) => Math.sin(i / 8) * 0.3);
    expect(isAudible(speech)).toBe(true);
  });
});

describe("the recording limit", () => {
  it("stays inside what a serverless function will accept as a body", () => {
    // 4.5 MB is the ceiling; the longest recording has to fit under it with
    // room to spare or the upload dies before DeepSeek ever sees it.
    expect(MAX_RECORDING_SECONDS * BYTES_PER_SECOND).toBeLessThan(4 * 1024 * 1024);
  });
});
