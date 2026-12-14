/** Pure logic for the island map: which places have a released session, and which have been listened to on this device. */

export interface MapPlaceInput {
  id: string;
  name: string;
  region: string;
  image?: { src: string; alt: string };
}
export interface MapRegion { id: string; name: string }
export interface MapSession { slug: string; title: string; day: number }
export interface CurriculumEntry { day: number; place: string }

export interface MapPlace {
  id: string;
  name: string;
  region: string;
  image?: { src: string; alt: string };
  /** Every released session at this place, earliest day first. */
  sessions: MapSession[];
  /** True once a session at this place has been listened to on this device. */
  visited: boolean;
}

/** Every released session of each place, earliest day first, by place id. Sessions whose day is not in the curriculum have no place. */
export function sessionsByPlace(sessions: MapSession[], curriculum: CurriculumEntry[]): Map<string, MapSession[]> {
  const placeOfDay = new Map(curriculum.map((c) => [c.day, c.place]));
  const out = new Map<string, MapSession[]>();
  for (const s of [...sessions].sort((a, b) => a.day - b.day)) {
    const place = placeOfDay.get(s.day);
    if (place) out.set(place, [...(out.get(place) ?? []), s]);
  }
  return out;
}

/** Place ids listened to, from the titles of sessions finished on this device (visit log, and older rating history). */
export function visitedPlaceIds(finished: { session: string }[], sessions: MapSession[], curriculum: CurriculumEntry[]): Set<string> {
  const placeOfDay = new Map(curriculum.map((c) => [c.day, c.place]));
  const placeOfTitle = new Map<string, string>();
  for (const s of sessions) {
    const place = placeOfDay.get(s.day);
    if (place) placeOfTitle.set(s.title, place);
  }
  const out = new Set<string>();
  for (const r of finished) {
    const place = placeOfTitle.get(r.session);
    if (place) out.add(place);
  }
  return out;
}

export function buildMapPlaces(places: MapPlaceInput[], sessions: MapSession[], curriculum: CurriculumEntry[], finished: { session: string }[] = []): MapPlace[] {
  const linked = sessionsByPlace(sessions, curriculum);
  const visited = visitedPlaceIds(finished, sessions, curriculum);
  return places.map((p) => {
    return { ...p, sessions: linked.get(p.id) ?? [], visited: visited.has(p.id) };
  });
}

/** Places grouped by region, in the order the regions are listed. A region with no place is left out. */
export function groupByRegion(places: MapPlace[], regions: MapRegion[]): { region: MapRegion; places: MapPlace[] }[] {
  return regions
    .map((region) => ({ region, places: places.filter((p) => p.region === region.id) }))
    .filter((g) => g.places.length > 0);
}

/** Wording for a place's state. Unvisited places are simply quiet: never "locked", "missed" or "incomplete". */
export function placeStatus(p: { visited: boolean; sessions: unknown[] }): string {
  if (p.visited) return 'You have been here';
  if (p.sessions.length > 0) return 'A session is waiting here';
  return 'Quiet for now';
}

/**
 * Where you could go next: up to `limit` places not yet visited that have a released session waiting,
 * each with its earliest released session, the place whose session comes first in the programme first.
 * Empty when no unvisited place has a released session: no count of visited or total places is ever given.
 */
export function nextPlaces(places: MapPlace[], limit = 3): { place: MapPlace; session: MapSession }[] {
  return places
    .filter((p) => !p.visited && p.sessions.length > 0)
    .map((place) => ({ place, session: place.sessions.reduce((a, b) => (b.day < a.day ? b : a)) }))
    .sort((a, b) => a.session.day - b.session.day)
    .slice(0, limit);
}

/** The opening words of the "where you could go next" line, for one place or several. */
export function nextPlacesLead(count: number): string {
  return count === 1 ? 'A session is waiting at ' : 'Sessions are waiting at ';
}

/** What follows the item at `index` in a list of `count` names: ", ", " and ", or "." after the last. */
export function listJoiner(index: number, count: number): string {
  if (index === count - 1) return '.';
  return index === count - 2 ? ' and ' : ', ';
}

/** A place name as it reads inside a sentence: "The Harbour" becomes "the Harbour". */
export function inSentence(name: string): string {
  return name.replace(/^The /, 'the ');
}

/** Where each region sits on the map's 320 x 240 drawing, as a centre point, with places spread around it. */
export const REGION_CENTRES: Record<string, { x: number; y: number }> = {
  'the-cove': { x: 70, y: 175 },
  'pine-path': { x: 125, y: 120 },
  'fishing-village': { x: 235, y: 170 },
  'high-plateau': { x: 205, y: 70 },
};

/** A dot position for each place: spread on a small ring around its region's centre, so no two overlap. */
export function dotPositions(places: MapPlace[]): Map<string, { x: number; y: number }> {
  const out = new Map<string, { x: number; y: number }>();
  const byRegion = new Map<string, MapPlace[]>();
  for (const p of places) byRegion.set(p.region, [...(byRegion.get(p.region) ?? []), p]);
  for (const [region, list] of byRegion) {
    const c = REGION_CENTRES[region] ?? { x: 160, y: 120 };
    list.forEach((p, i) => {
      const angle = (2 * Math.PI * i) / list.length - Math.PI / 2;
      out.set(p.id, { x: Math.round(c.x + 24 * Math.cos(angle)), y: Math.round(c.y + 18 * Math.sin(angle)) });
    });
  }
  return out;
}
