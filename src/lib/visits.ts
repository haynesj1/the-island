/** Sessions finished on this device, kept apart from the optional calm ratings (no account, no network). */
export const VISITS_KEY = 'island.visits.v1';

type Store = Pick<Storage, 'getItem' | 'setItem'>;

export interface Visit { at: string; session: string }

/** Reads the visit log; never throws (storage may be blocked or corrupt). */
export function loadVisits(store: Store | undefined): Visit[] {
  try {
    const raw = store?.getItem(VISITS_KEY);
    if (!raw) return [];
    const data: unknown = JSON.parse(raw);
    if (!Array.isArray(data)) return [];
    return data.filter((v): v is Visit => typeof v === 'object' && v !== null && typeof v.at === 'string' && typeof v.session === 'string');
  } catch {
    return [];
  }
}

/** Records that a session was finished, whether or not the listener rated it. Returns whether it was stored. */
export function recordVisit(store: Store | undefined, visit: Visit): boolean {
  if (!store) return false;
  try {
    store.setItem(VISITS_KEY, JSON.stringify([...loadVisits(store), visit]));
    return true;
  } catch {
    return false;
  }
}
