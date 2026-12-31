import { VISITED } from "./group";
import { whereLine } from "./maps";

/**
 * A city's list, as text somebody can paste into a chat.
 *
 * Plain text on purpose: it is read in WhatsApp, by someone who does not have
 * the app and never will. No links, no markdown, nothing that renders as a box
 * of symbols on the other side.
 */

export interface ShareablePlace {
  name: string;
  address?: string | null;
  zone?: string | null;
  city?: string | null;
  cuisine?: string | null;
  priceRange?: string | null;
  favoriteDish?: string | null;
  status: string;
  rating?: number | null;
}

export interface ShareLabels {
  /** The words that open the message; the city name is added after them. */
  heading: string;
  /** What the heading says for the places nobody gave a city. */
  headingNoCity: string;
  visited: string;
  wantToGo: string;
  /** The word that goes before the dish, as in "order: pad thai". */
  dish: string;
}

/** One place on one line, with only the parts that are known. */
export function placeLine(place: ShareablePlace, labels: ShareLabels): string {
  const visited = place.status === VISITED;
  const status =
    visited && typeof place.rating === "number"
      ? `${labels.visited} ${place.rating}/10`
      : visited
        ? labels.visited
        : labels.wantToGo;

  const parts = [
    place.name,
    whereLine(place),
    [filled(place.cuisine), filled(place.priceRange)].filter(Boolean).join(" ") || null,
    status,
    filled(place.favoriteDish) ? `${labels.dish}: ${filled(place.favoriteDish)}` : null,
  ].filter(Boolean);

  return `• ${parts.join(" — ")}`;
}

/**
 * The whole message for one city.
 *
 * Returns an empty string when the city has no places, so a page never shares
 * a heading with nothing under it.
 */
export function cityShareText(
  city: string | null,
  places: ShareablePlace[],
  labels: ShareLabels,
): string {
  if (places.length === 0) return "";
  const heading = filled(city) ? `${labels.heading} ${filled(city)}` : labels.headingNoCity;
  return [heading, "", ...places.map((p) => placeLine(p, labels))].join("\n");
}

const filled = (value: string | null | undefined): string => (value ?? "").trim();
