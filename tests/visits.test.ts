import { describe, expect, it } from 'vitest';
import { VISITS_KEY, loadVisits, recordVisit } from '../src/lib/visits';
import { clearRatings, saveRating } from '../src/lib/calm-rating';

function fakeStore() {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) };
}

describe('visit log', () => {
  it('records a finished session even when both ratings are skipped', () => {
    const store = fakeStore();
    expect(saveRating(store, { at: 'x', session: 'A', before: null, after: null })).toBe(false); // nothing stored for ratings
    expect(recordVisit(store, { at: '2026-12-01T10:00:00Z', session: 'A' })).toBe(true);
    expect(loadVisits(store)).toEqual([{ at: '2026-12-01T10:00:00Z', session: 'A' }]);
  });

  it('survives clearing the ratings', () => {
    const store = fakeStore();
    recordVisit(store, { at: 't', session: 'A' });
    clearRatings(store);
    expect(loadVisits(store)).toHaveLength(1);
  });

  it('never throws on blocked or corrupt storage', () => {
    expect(loadVisits(undefined)).toEqual([]);
    expect(recordVisit(undefined, { at: 't', session: 'A' })).toBe(false);
    const store = fakeStore();
    store.setItem(VISITS_KEY, '{not json');
    expect(loadVisits(store)).toEqual([]);
    expect(recordVisit({ getItem: () => null, setItem: () => { throw new Error('full'); } }, { at: 't', session: 'A' })).toBe(false);
  });
});
