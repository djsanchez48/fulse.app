/**
 * What the recipes list is currently asking the server for.
 *
 * The spinner is derived from this instead of being a flag someone has to
 * remember to switch off. The flag version got stuck: picking the collection
 * that was already active turned it on, React discarded the filter's setState
 * because the value had not changed, the effect never re-ran, and the spinner
 * span forever. Derived, an unchanged filter produces an unchanged key, so
 * there is nothing to get stuck.
 */
export interface ListFilters {
  search: string;
  timeFilter: string | null;
  activeCollection: string | null;
  /** Bumped by handlers that want a refetch without changing a filter. */
  reloadToken: number;
}

export function buildRequestKey(f: ListFilters): string {
  return [f.search, f.timeFilter ?? "", f.activeCollection ?? "", f.reloadToken].join("|");
}

/** Loading = what is on screen does not correspond to what is being asked for. */
export function isListLoading(loadedKey: string | null, requestKey: string): boolean {
  return loadedKey !== requestKey;
}
