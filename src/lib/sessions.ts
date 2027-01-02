/** Pure helpers for session pages and "today's session". No DOM, no storage: callers pass values in. */

export interface SessionInfo {
  slug: string;
  /** Programme day the session belongs to; 0 marks the placeholder, used only when nothing else is available. */
  day: number;
  title: string;
  audio: string;
  minutes?: number;
  /** Id of the place the session visits (from `content/curriculum.json` by day; `place:` in its front matter overrides it), used to choose the home page picture. */
  place?: string;
  /** The session's own picture, from `image:` and `image_alt:` in its front matter. Absent until Jordan approves one. */
  image?: PictureData;
}

/** A picture and its alt text. The "AI-generated" credit is added by the picture component. */
export interface PictureData { src: string; alt: string }

export interface ParsedScript {
  meta: Record<string, string>;
  title: string;
  /** Spoken paragraphs with pause directives removed. */
  transcript: string[];
  /** Total seconds of `[PAUSE n s]` and `[SILENCE n s]` directives in the script body. */
  pauseSeconds: number;
}

/** A script is published only when Jordan has approved it and added `released: true` to its front matter. */
export function isReleased(meta: Record<string, string>): boolean {
  return meta.released === 'true';
}

const TOKEN = /\[(?:PAUSE|SILENCE) \d+ s\]/g;

/** Total seconds of pause and silence directives in a script body. */
export function totalPauseSeconds(body: string): number {
  return [...body.matchAll(/\[(?:PAUSE|SILENCE) (\d+) s\]/g)].reduce((sum, m) => sum + Number(m[1]), 0);
}

/**
 * The length shown to a listener, in whole minutes: the speech minutes from the front matter (which the safety lint
 * keeps using on their own) plus the pauses. Undefined when the script gives no usable speech length.
 */
export function sessionMinutes(speechMinutes: unknown, pauseSeconds: number): number | undefined {
  if (speechMinutes === undefined || speechMinutes === null || speechMinutes === '') return undefined;
  const speech = Number(speechMinutes);
  if (!Number.isFinite(speech)) return undefined;
  return Math.round(speech + pauseSeconds / 60);
}

export function parseScript(text: string): ParsedScript {
  const lines = text.split(/\r?\n/);
  const meta: Record<string, string> = {};
  let start = 0;
  if (lines[0]?.trim() === '---') {
    const end = lines.indexOf('---', 1);
    if (end > 0) {
      for (const l of lines.slice(1, end)) {
        const m = /^(\w+):\s*(.*)$/.exec(l.trim());
        if (m) meta[m[1]] = m[2].trim();
      }
      start = end + 1;
    }
  }
  const body = lines.slice(start);
  const heading = body.find((l) => /^#\s+/.test(l));
  const title = meta.title || heading?.replace(/^#\s+/, '').trim() || 'Session';
  const transcript = body
    .join('\n')
    .split(/\n\s*\n/)
    .map((p) => p.split('\n').filter((l) => !/^#/.test(l)).join(' ').replace(TOKEN, '').replace(/\s+/g, ' ').trim())
    .filter(Boolean);
  return { meta, title, transcript, pauseSeconds: totalPauseSeconds(body.join('\n')) };
}

const DAY_MS = 86_400_000;

/** Local calendar date as YYYY-MM-DD (not UTC, so the day changes at the listener's midnight). */
export function localDateString(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** Programme day (1-based) for a device start date; invalid or future starts count as day 1. Capped at totalDays. */
export function programmeDay(startDate: string, today: string, totalDays = 100): number {
  const parse = (s: string) => {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
    return m ? Date.UTC(+m[1], +m[2] - 1, +m[3]) : NaN;
  };
  const diff = Math.round((parse(today) - parse(startDate)) / DAY_MS);
  if (!Number.isFinite(diff) || diff < 0) return 1;
  return Math.min(diff + 1, totalDays);
}

/**
 * Today's session: the latest published session whose day has arrived. Sessions come about weekly,
 * so between them the listener is offered the most recent one. If none has arrived (or only the
 * placeholder exists) fall back to the earliest available session.
 */
export function todaysSession(sessions: SessionInfo[], day: number): SessionInfo | undefined {
  const sorted = [...sessions].sort((a, b) => a.day - b.day);
  const arrived = sorted.filter((s) => s.day <= day);
  return arrived[arrived.length - 1] ?? sorted[0];
}

const OWN_ORIGIN = 'https://own-origin.invalid';

/**
 * True for a path on the app's own address ("/images/x.webp"); false for another origin ("https://…", "//…", "/\…")
 * or a relative path. The service worker caches and saves only same-origin files, so a picture must be one of these
 * to work offline once seen. Media on R2 reaches the app through a same-origin route, never a cross-origin address.
 */
export function isSameOriginPath(src: string): boolean {
  if (!src.startsWith('/')) return false;
  try {
    return new URL(src, OWN_ORIGIN).origin === OWN_ORIGIN;
  } catch {
    return false;
  }
}

/** Fails the build for a picture on another address: it would show online but not offline. */
export function assertSameOriginPicture(src: string, owner: string): void {
  if (!isSameOriginPath(src)) {
    throw new Error(`${owner}: picture "${src}" must be a path on the app's own address (starting with /), so it works offline once seen. Serve R2 media through a same-origin route.`);
  }
}

/** The session's own picture from its front matter; none unless both the file and its alt text are given. The file must be a same-origin path. */
export function sessionPicture(meta: Record<string, string>): PictureData | undefined {
  const src = meta.image?.trim();
  const alt = meta.image_alt?.trim();
  if (!src || !alt) return undefined;
  assertSameOriginPicture(src, 'image in a session script');
  return { src, alt };
}

/** The picture of the place today's session visits, or none if the session names no place or that place has no picture yet. */
export function placePicture(session: SessionInfo | undefined, places: Record<string, PictureData>): PictureData | undefined {
  return session?.place ? places[session.place] : undefined;
}

/** The place a programme day visits, from `sessions[].place` in content/curriculum.json; none for a day the map does not list. */
export function placeForDay(curriculum: { sessions: { day: number; place: string }[] }, day: number): string | undefined {
  return curriculum.sessions.find((s) => s.day === day)?.place || undefined;
}

/** Files "Save for offline" stores for a session: its page, its audio and its picture. The worker keeps only same-origin paths, so a picture on another origin (which `sessionPicture` already refuses) is left out. */
export function offlineUrls(pagePath: string, session: { audio: string; image?: PictureData }): string[] {
  const src = session.image?.src;
  return [pagePath, session.audio, ...(src && isSameOriginPath(src) ? [src] : [])];
}
