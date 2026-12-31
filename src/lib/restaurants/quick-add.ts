import { VISITED, isValidRating, isValidPriceRange } from "./group";
import { whereLine } from "./maps";
import { addressToDigits } from "./address";
import type { ParsedNewRestaurant } from "@/types/schemas";

/**
 * Adding a place from the list, in one go.
 *
 * The rules live here rather than in the page because they decide whether a
 * sentence costs a paid call, and what reaches the database when it does.
 */

/** Fields a new place can be created with. */
export interface NewPlace {
  name: string;
  city: string | null;
  zone: string | null;
  cuisine: string | null;
  favoriteDish: string | null;
  priceRange: string | null;
  address: string | null;
  notes: string | null;
  status: string | null;
  rating: number | null;
}

/**
 * Whether this is a name or a sentence about a place.
 *
 * A name goes straight into the list: no model, no wait, no cost. Only
 * something with the shape of a sentence — a comma, or more words than a name
 * usually has — is worth paying to split.
 */
export function looksLikeASentence(text: string): boolean {
  const clean = text.trim();
  if (clean === "") return false;
  if (clean.includes(",")) return true;
  return clean.split(/\s+/).length > 4;
}

/**
 * What the model said, cleaned up into something the create route will accept.
 *
 * A rating of 42 or a price range of "caro" would be refused by the API and
 * take the whole dictation down with them. They are dropped instead: one field
 * lost beats the place not being created.
 */
export function fieldsForCreate(parsed: ParsedNewRestaurant): NewPlace | null {
  const name = (parsed.name ?? "").trim();
  if (name === "") return null;

  const said = (parsed.status ?? "").trim().toLowerCase();

  return {
    name,
    city: clean(parsed.city),
    zone: clean(parsed.zone),
    cuisine: clean(parsed.cuisine),
    favoriteDish: clean(parsed.favoriteDish),
    priceRange: isValidPriceRange(clean(parsed.priceRange)) ? clean(parsed.priceRange) : null,
    // An address said out loud is words; here it is numbers.
    address: addressToDigits(parsed.address),
    notes: clean(parsed.notes),
    // Lower-cased on the way in: the model writes "Visitado" as often as not,
    // and the status the API accepts is an exact match by design.
    status: said === VISITED ? VISITED : null,
    rating: isValidRating(parsed.rating) ? parsed.rating : null,
  };
}

/**
 * The one line shown after a place is added, so it can be recognised without
 * opening it: "Carmen · El Poblado, Medellín · italiana".
 */
export function summaryOf(place: {
  name: string;
  address?: string | null;
  zone?: string | null;
  city?: string | null;
  cuisine?: string | null;
}): string {
  return [place.name, whereLine(place), clean(place.cuisine)].filter(Boolean).join(" · ");
}

function clean(raw: string | null | undefined): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  return trimmed === "" ? null : trimmed;
}
