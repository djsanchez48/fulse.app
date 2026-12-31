/**
 * Turning what the microphone heard into a file DeepSeek will accept.
 *
 * Their speech endpoint takes 16-bit PCM WAV or Ogg Opus and nothing else, and
 * Safari's `MediaRecorder` hands back MP4/AAC, so the phone has to write the
 * WAV itself. All of this is pure arithmetic on purpose: the part that can be
 * wrong in a way nobody hears until the transcript comes back wrong is the part
 * that has tests.
 */

/** What we send. 16 kHz is plenty for speech and a third the size of 48 kHz. */
export const TARGET_SAMPLE_RATE = 16000;

/**
 * How long one dictation may run.
 *
 * DeepSeek allows 120 s, but a Vercel function only receives about 4.5 MB of
 * body, and 16 kHz mono 16-bit costs 32 KB per second: 120 s is 3.8 MB, which
 * passes by a hair. 90 s is 2.9 MB, and is far more than one restaurant needs.
 */
export const MAX_RECORDING_SECONDS = 90;

/** Bytes one second of the audio we send weighs. */
export const BYTES_PER_SECOND = TARGET_SAMPLE_RATE * 2;

export function concatChunks(chunks: Float32Array[]): Float32Array {
  let total = 0;
  for (const c of chunks) total += c.length;
  const out = new Float32Array(total);
  let at = 0;
  for (const c of chunks) {
    out.set(c, at);
    at += c.length;
  }
  return out;
}

/**
 * Drop the sample rate by averaging each group of samples rather than picking
 * one of them. Picking is cheaper and aliases: a hiss in the room comes back as
 * a tone, and the recognizer hears it too.
 */
export function downsample(
  input: Float32Array,
  fromRate: number,
  toRate: number = TARGET_SAMPLE_RATE,
): Float32Array {
  if (!Number.isFinite(fromRate) || fromRate <= 0) return new Float32Array(0);
  if (toRate >= fromRate) return input;

  const ratio = fromRate / toRate;
  const outLength = Math.floor(input.length / ratio);
  const out = new Float32Array(outLength);

  for (let i = 0; i < outLength; i++) {
    const start = Math.floor(i * ratio);
    const end = Math.min(Math.floor((i + 1) * ratio), input.length);
    let sum = 0;
    let n = 0;
    for (let j = start; j < end; j++) {
      sum += input[j];
      n++;
    }
    out[i] = n > 0 ? sum / n : 0;
  }
  return out;
}

/**
 * Write the 44-byte RIFF header and the samples as signed 16-bit integers.
 *
 * Samples outside -1..1 are clamped, not wrapped: a float of 1.4 turned into an
 * integer without clamping overflows to a large negative number, which is a
 * click loud enough to swallow the word next to it.
 */
export function encodeWav(
  samples: Float32Array,
  sampleRate: number = TARGET_SAMPLE_RATE,
): ArrayBuffer {
  const buffer = new ArrayBuffer(44 + samples.length * 2);
  const view = new DataView(buffer);

  const ascii = (at: number, text: string) => {
    for (let i = 0; i < text.length; i++) view.setUint8(at + i, text.charCodeAt(i));
  };

  ascii(0, "RIFF");
  view.setUint32(4, 36 + samples.length * 2, true); // size of everything after this field
  ascii(8, "WAVE");
  ascii(12, "fmt ");
  view.setUint32(16, 16, true); // size of this fmt block
  view.setUint16(20, 1, true); // 1 = uncompressed PCM
  view.setUint16(22, 1, true); // mono: DeepSeek reads only the left channel anyway
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true); // bytes per second
  view.setUint16(32, 2, true); // bytes per frame
  view.setUint16(34, 16, true); // bits per sample
  ascii(36, "data");
  view.setUint32(40, samples.length * 2, true);

  for (let i = 0; i < samples.length; i++) {
    const clamped = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(44 + i * 2, clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff, true);
  }

  return buffer;
}

/**
 * Whether there is any voice in here at all.
 *
 * A recording of silence costs a paid call and comes back empty, which reads to
 * the person as "it did not understand me" instead of "the microphone heard
 * nothing". Cheaper to notice before sending.
 */
export function isAudible(samples: Float32Array, threshold = 0.004): boolean {
  if (samples.length === 0) return false;
  let sum = 0;
  for (let i = 0; i < samples.length; i++) sum += samples[i] * samples[i];
  return Math.sqrt(sum / samples.length) > threshold;
}
