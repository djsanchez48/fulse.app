/**
 * The rules for a list of places, kept out of the screen that draws it so they
 * can be tested without a browser. See docs/HU-restaurantes.md.
 */

export const VISITED = "visitado";
export const WANT_TO_GO = "pendiente";
export const STATUSES = [VISITED, WANT_TO_GO] as const;
export const PRICE_RANGES = ["$", "$$", "$$$"] as const;

export interface Restaurant {
  id: string;
  name: string;
  city: string | null;
  zone: string | null;
  cuisine: string | null;
  status: string;
  rating: number | null;
  priceRange: string | null;
  /**
   * Optional because the grouping rules never needed it and two dozen tests
   * build this shape by hand. The list reads it to answer "where is this?",
   * which turned out to be the question people actually open the list with.
   */
  address?: string | null;
}

/** Only these two mean anything; anything else is stored as "want to go". */
export function normaliseStatus(raw: unknown): string {
  return raw === VISITED ? VISITED : WANT_TO_GO;
}

/**
 * 1 to 10, decimals allowed so 8.5 is sayable. Null is valid and means "not
 * rated" — a place you want to go has no score yet, and that is not an error.
 */
export function isValidRating(raw: unknown): raw is number | null {
  if (raw === null || raw === undefined) return true;
  if (typeof raw !== "number" || !Number.isFinite(raw)) return false;
  return raw >= 1 && raw <= 10;
}

export function isValidPriceRange(raw: unknown): boolean {
  if (raw === null || raw === undefined || raw === "") return true;
  return (PRICE_RANGES as readonly string[]).includes(raw as string);
}

/**
 * A place with no city is not a mistake — the quick-add form only asks for a
 * name — so it needs somewhere to live rather than disappearing from the list.
 */
export const NO_CITY = "";
export const NO_ZONE = "";

export interface ZoneGroup { zone: string; restaurants: Restaurant[] }
export interface CityGroup { city: string; zones: ZoneGroup[]; total: number }

/**
 * City → zone, as the HU asks for. Cities come ordered by how many places they
 * hold, so the one you live in floats to the top without anybody configuring
 * it. Inside a zone: the ones you have been to first, best rated first, and
 * the ones you still want to try at the end — an unrated place you visited
 * sorts below a rated one but still above the pending ones.
 */
export function groupByCityAndZone(restaurants: Restaurant[]): CityGroup[] {
  const cities = new Map<string, Map<string, Restaurant[]>>();

  for (const r of restaurants) {
    const city = r.city?.trim() || NO_CITY;
    const zone = r.zone?.trim() || NO_ZONE;
    if (!cities.has(city)) cities.set(city, new Map());
    const zones = cities.get(city)!;
    if (!zones.has(zone)) zones.set(zone, []);
    zones.get(zone)!.push(r);
  }

  const out: CityGroup[] = [];
  for (const [city, zones] of cities) {
    const zoneGroups: ZoneGroup[] = [];
    let total = 0;
    for (const [zone, list] of zones) {
      total += list.length;
      zoneGroups.push({ zone, restaurants: [...list].sort(byVisitedThenRating) });
    }
    // Zones alphabetically, but one with no zone last: it is a leftover bucket,
    // not a place, and an empty string would otherwise sort to the top.
    zoneGroups.sort((a, b) => {
      if (a.zone === NO_ZONE) return 1;
      if (b.zone === NO_ZONE) return -1;
      return a.zone.localeCompare(b.zone, "es");
    });
    out.push({ city, zones: zoneGroups, total });
  }

  out.sort((a, b) => {
    if (a.city === NO_CITY) return 1;
    if (b.city === NO_CITY) return -1;
    if (b.total !== a.total) return b.total - a.total;
    return a.city.localeCompare(b.city, "es");
  });
  return out;
}

function byVisitedThenRating(a: Restaurant, b: Restaurant): number {
  const aVisited = a.status === VISITED;
  const bVisited = b.status === VISITED;
  if (aVisited !== bVisited) return aVisited ? -1 : 1;
  const aRating = a.rating ?? -1;
  const bRating = b.rating ?? -1;
  if (bRating !== aRating) return bRating - aRating;
  return a.name.localeCompare(b.name, "es");
}

/** What the filter bar offers, built from what is actually in the list. */
export function cuisinesIn(restaurants: Restaurant[]): string[] {
  const seen = new Set<string>();
  for (const r of restaurants) {
    const c = r.cuisine?.trim();
    if (c) seen.add(c);
  }
  return [...seen].sort((a, b) => a.localeCompare(b, "es"));
}

export interface Filters { status?: string | null; city?: string | null; cuisine?: string | null; search?: string | null }

export function applyFilters(restaurants: Restaurant[], f: Filters): Restaurant[] {
  const needle = f.search?.trim().toLowerCase() ?? "";
  return restaurants.filter((r) => {
    if (f.status && r.status !== f.status) return false;
    if (f.city && (r.city?.trim() || NO_CITY) !== f.city) return false;
    if (f.cuisine && r.cuisine?.trim() !== f.cuisine) return false;
    if (needle && !r.name.toLowerCase().includes(needle)) return false;
    return true;
  });
}
