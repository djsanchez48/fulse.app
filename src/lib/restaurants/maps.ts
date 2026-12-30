/**
 * Where a place is, as a link you can open.
 *
 * No geocoding service, no API key, no quota: Google Maps takes a plain search
 * in the URL, so the address we already have is enough to land on the place,
 * and on an iPhone it opens the Google Maps app when it is installed. David
 * asked whether we needed "un servicio barato o free" for this. We do not need
 * one at all.
 */

/** Google's documented search URL. `api=1` is what makes it a stable contract. */
const MAPS_SEARCH = "https://www.google.com/maps/search/?api=1&query=";

interface Place {
  name: string;
  address?: string | null;
  city?: string | null;
  mapsUrl?: string | null;
}

const filled = (value: string | null | undefined): string =>
  (value ?? "").trim();

/**
 * The link to open for a place, or null when we know too little to point
 * anywhere useful.
 *
 * A link typed by hand always wins: it may be a specific pin, a shared link or
 * a place the search would not find. The derived one is never stored — it is
 * built when it is shown, so correcting the address corrects the link instead
 * of leaving an old one lying around saying the wrong thing.
 */
export function mapsLinkFor(place: Place): string | null {
  const own = filled(place.mapsUrl);
  if (own) return own;

  // The name alone is not a location: "Mimo's" lands wherever the search feels
  // like. It takes a street or at least a city for the answer to mean anything.
  const where = [filled(place.address), filled(place.city)].filter(Boolean);
  if (where.length === 0) return null;

  return MAPS_SEARCH + encodeURIComponent([filled(place.name), ...where].join(", "));
}

/**
 * The line under a restaurant's name in the list: where it is, so the list can
 * answer "where do I feel like going?" and not only "what do I feel like
 * eating?". The address if there is one, and the zone and city when there is
 * not — never an empty line.
 */
export function whereLine(place: Place & { zone?: string | null }): string | null {
  const address = filled(place.address);
  if (address) return address;
  const parts = [filled(place.zone), filled(place.city)].filter(Boolean);
  return parts.length > 0 ? parts.join(", ") : null;
}
