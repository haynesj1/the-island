import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { buildMapPlaces, dotPositions, groupByRegion, placeStatus, sessionsByPlace, visitedPlaceIds } from '../src/lib/island-map';

const places = [
  { id: 'the-cove', name: 'The Cove', region: 'the-cove', image: { src: '/images/places/the-cove.webp', alt: 'A bay at sunset' } },
  { id: 'fig-lane', name: 'The Fig Lane', region: 'pine-path' },
  { id: 'the-harbour', name: 'The Harbour', region: 'fishing-village' },
];
const curriculum = [{ day: 1, place: 'the-cove' }, { day: 2, place: 'fig-lane' }, { day: 8, place: 'the-cove' }];
const sessions = [
  { slug: 's08', title: 'Back to the cove', day: 8 },
  { slug: 's01', title: 'Arrive at the cove', day: 1 },
  { slug: 'placeholder', title: 'Placeholder', day: 0 },
];
const pair = (session: string) => ({ at: '2026-12-01T10:00:00Z', session, before: 2 as const, after: null });

describe('island map', () => {
  it('links a place to its earliest released session; places without one stay unlinked', () => {
    const m = sessionsByPlace(sessions, curriculum);
    expect(m.get('the-cove')?.slug).toBe('s01');
    expect(m.has('fig-lane')).toBe(false); // day 2 is not released
    expect(m.has('the-harbour')).toBe(false);
  });

  it('marks a place visited from the on-device history, by session title', () => {
    expect([...visitedPlaceIds([pair('Back to the cove')], sessions, curriculum)]).toEqual(['the-cove']);
    expect(visitedPlaceIds([pair('Unknown session')], sessions, curriculum).size).toBe(0);
    expect(visitedPlaceIds([], sessions, curriculum).size).toBe(0);
    expect(visitedPlaceIds([pair('Placeholder')], sessions, curriculum).size).toBe(0); // day 0 belongs to no place
  });

  it('builds every place, visited or not, and never drops one', () => {
    const built = buildMapPlaces(places, sessions, curriculum, [pair('Arrive at the cove')]);
    expect(built.map((p) => p.id)).toEqual(['the-cove', 'fig-lane', 'the-harbour']);
    expect(built.map((p) => p.visited)).toEqual([true, false, false]);
    expect(built[0].sessionSlug).toBe('s01');
    expect(built[0].image?.src).toBe('/images/places/the-cove.webp');
  });

  it('words unvisited places as quiet, never as locked or missed', () => {
    expect(placeStatus({ visited: true, sessionSlug: 's01' })).toBe('You have been here');
    expect(placeStatus({ visited: false, sessionSlug: 's01' })).toBe('A session is waiting here');
    expect(placeStatus({ visited: false })).toBe('Quiet for now');
    for (const s of [placeStatus({ visited: false }), placeStatus({ visited: false, sessionSlug: 'x' })]) expect(s).not.toMatch(/lock|miss|incomplete|streak|fail/i);
  });

  it('groups by region in order and leaves out empty regions', () => {
    const regions = [{ id: 'pine-path', name: 'Pine' }, { id: 'the-cove', name: 'Cove' }, { id: 'high-plateau', name: 'Plateau' }];
    const g = groupByRegion(buildMapPlaces(places, sessions, curriculum), regions);
    expect(g.map((x) => x.region.id)).toEqual(['pine-path', 'the-cove']);
  });

  it('gives every real place its own dot position inside the drawing', () => {
    const data = JSON.parse(readFileSync('content/places.json', 'utf8')) as { places: typeof places };
    const dots = dotPositions(buildMapPlaces(data.places, [], []));
    expect(dots.size).toBe(data.places.length);
    const keys = [...dots.values()].map((d) => `${d.x},${d.y}`);
    expect(new Set(keys).size).toBe(keys.length);
    for (const d of dots.values()) {
      expect(d.x).toBeGreaterThan(0); expect(d.x).toBeLessThan(320);
      expect(d.y).toBeGreaterThan(0); expect(d.y).toBeLessThan(240);
    }
  });
});
