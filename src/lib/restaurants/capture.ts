/**
 * Turning one dictated sentence into a filled-in form.
 *
 * The rule that matters lives here and not in the page, because it is the one
 * that decides whether David trusts the button: **what you already wrote wins.**
 * A helper that silently replaced a field you had typed would make the form
 * something to supervise instead of something to use.
 */

import {
  VISITED,
  isValidRating,
  isValidPriceRange,
  normaliseStatus,
} from "./group";
import { addressToDigits } from "./address";

/** What the model is allowed to hand back. Everything optional, everything doubtful. */
export interface Capture {
  city?: string | null;
  zone?: string | null;
  cuisine?: string | null;
  favoriteDish?: string | null;
  priceRange?: string | null;
  address?: string | null;
  notes?: string | null;
  status?: string | null;
  rating?: number | null;
}

/** The part of the form a capture can touch. */
export interface Fillable {
  city: string | null;
  zone: string | null;
  cuisine: string | null;
  favoriteDish: string | null;
  priceRange: string | null;
  address: string | null;
  notes: string | null;
  status: string;
  rating: number | null;
}

const TEXT_FIELDS = [
  "city",
  "zone",
  "cuisine",
  "favoriteDish",
  "priceRange",
  "address",
  "notes",
] as const;

type TextField = (typeof TEXT_FIELDS)[number];

/** The i18n key that names each field, for telling someone what was left alone. */
export const FIELD_LABEL_KEY: Record<string, string> = {
  city: "rest.city",
  zone: "rest.zone",
  cuisine: "rest.cuisine",
  favoriteDish: "rest.favorite_dish",
  priceRange: "rest.price",
  address: "rest.address",
  notes: "rest.notes",
  rating: "rest.rating",
};

const clean = (value: string | null | undefined): string => (value ?? "").trim();

const isEmpty = (value: string | null | undefined): boolean => clean(value) === "";

export interface CaptureResult<T> {
  /** The form as it should now look. A new object: nothing is mutated. */
  next: T;
  /** Fields the capture had something to say about and was not allowed to touch. */
  ignored: string[];
  /** Fields it actually filled, so the page can say it did something. */
  filled: string[];
}

/**
 * Merge what was understood into the form.
 *
 * - An empty field gets filled.
 * - A field you already wrote is never overwritten; it is reported in `ignored`
 *   so nothing is lost in silence.
 * - Nonsense is dropped rather than reported: a price range that is not $, $$
 *   or $$$, or a score outside 1-10, never reaches the form.
 * - The status toggle only ever moves towards "visitado". Saying "ya fui" is a
 *   statement; saying nothing is not a statement that you have not been, and
 *   the toggle is one tap away either way.
 */
export function applyCapture<T extends Fillable>(
  form: T,
  capture: Capture,
): CaptureResult<T> {
  const next = { ...form };
  const ignored: string[] = [];
  const filled: string[] = [];

  for (const field of TEXT_FIELDS) {
    let value = clean(capture[field as TextField]);
    if (value === "") continue;
    if (field === "priceRange" && !isValidPriceRange(value)) continue;
    // Here an address is a number, and a dictation is words.
    if (field === "address") value = addressToDigits(value) ?? value;

    if (isEmpty(form[field])) {
      next[field] = value as T[TextField];
      filled.push(field);
    } else if (clean(form[field]) !== value) {
      ignored.push(field);
    }
  }

  if (capture.rating !== null && capture.rating !== undefined && isValidRating(capture.rating)) {
    if (form.rating === null) {
      next.rating = capture.rating as T["rating"];
      filled.push("rating");
    } else if (form.rating !== capture.rating) {
      ignored.push("rating");
    }
  }

  // Lower-cased on the way in: the model writes "Visitado" as often as not, and
  // `normaliseStatus` is an exact match by design — anything it does not
  // recognise is treated as "quiero ir".
  const said = clean(capture.status).toLowerCase();
  if (said !== "" && normaliseStatus(said) === VISITED && form.status !== VISITED) {
    next.status = VISITED as T["status"];
    filled.push("status");
  }

  return { next, ignored, filled };
}
