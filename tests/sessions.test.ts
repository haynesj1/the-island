import { describe, expect, it } from 'vitest';
import { isReleased, isSameOriginPath, localDateString, offlineUrls, parseScript, placeForDay, placePicture, programmeDay, sessionMinutes, totalPauseSeconds, sessionPicture, todaysSession, type SessionInfo } from '../src/lib/sessions';
import curriculum from '../content/curriculum.json';
import { placePictures } from '../src/lib/place-pictures';

const s = (slug: string, day: number): SessionInfo => ({ slug, day, title: slug, audio: `/audio/${slug}.mp3` });

describe('programmeDay', () => {
  it('is day 1 on the start date', () => expect(programmeDay('2026-11-16', '2026-11-16')).toBe(1));
  it('counts days since the start', () => expect(programmeDay('2026-11-16', '2026-11-23')).toBe(8));
  it('treats a future or invalid start as day 1', () => {
    expect(programmeDay('2026-12-01', '2026-11-16')).toBe(1);
    expect(programmeDay('nonsense', '2026-11-16')).toBe(1);
  });
  it('caps at the programme length', () => expect(programmeDay('2026-01-01', '2027-06-01')).toBe(100));
  it('is not thrown by a clock change', () => expect(programmeDay('2026-03-28', '2026-03-30')).toBe(3));
});

describe('localDateString', () => {
  it('uses the local calendar date, zero-padded', () => expect(localDateString(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05'));
});

describe("todaysSession", () => {
  const list = [s('002', 8), s('placeholder', 0), s('001', 1), s('003', 15)];
  it('picks the latest session whose day has arrived', () => {
    expect(todaysSession(list, 1)?.slug).toBe('001');
    expect(todaysSession(list, 7)?.slug).toBe('001');
    expect(todaysSession(list, 8)?.slug).toBe('002');
    expect(todaysSession(list, 100)?.slug).toBe('003');
  });
  it('falls back to the placeholder while nothing real is published', () => {
    expect(todaysSession([s('placeholder', 0)], 5)?.slug).toBe('placeholder');
  });
  it('falls back to the earliest session if none has arrived', () => expect(todaysSession([s('002', 8)], 1)?.slug).toBe('002'));
  it('returns undefined with no sessions', () => expect(todaysSession([], 3)).toBeUndefined());
});

describe('parseScript', () => {
  const text = '---\nday: 0\ntitle: A title: with colon\naudio: /a.wav\n---\n# Heading\n\nFirst line. [PAUSE 3 s]\n\nSecond\npara. [SILENCE 10 s]\n';
  it('reads front matter and title', () => {
    const p = parseScript(text);
    expect(p.meta.audio).toBe('/a.wav');
    expect(p.title).toBe('A title: with colon');
  });
  it('drops directives, headings and front matter from the transcript', () => {
    expect(parseScript(text).transcript).toEqual(['First line.', 'Second para.']);
  });
  it('falls back to the heading for a title', () => expect(parseScript('# Only heading\n\nHi.').title).toBe('Only heading'));
});

describe('isReleased', () => {
  it('is true only with released: true', () => {
    expect(isReleased(parseScript('---\nreleased: true\n---\n# T\n\nHi.').meta)).toBe(true);
    expect(isReleased(parseScript('---\nday: 1\n---\n# T\n\nHi.').meta)).toBe(false);
    expect(isReleased({})).toBe(false);
  });
});

describe('pictures on screens', () => {
  it('reads a session picture only when both the file and alt text are given', () => {
    expect(sessionPicture({ image: '/images/sessions/001.webp', image_alt: 'A pale shoreline' })).toEqual({ src: '/images/sessions/001.webp', alt: 'A pale shoreline' });
    expect(sessionPicture({ image: '/x.webp' })).toBeUndefined();
    expect(sessionPicture({})).toBeUndefined();
  });
  it('accepts only a path on the app\'s own address, so a picture works offline once seen', () => {
    expect(isSameOriginPath('/images/sessions/001.webp')).toBe(true);
    expect(isSameOriginPath('/media/sessions/001.webp')).toBe(true);
    expect(isSameOriginPath('https://media.example/001.webp')).toBe(false);
    expect(isSameOriginPath('//media.example/001.webp')).toBe(false);
    expect(isSameOriginPath('/\\media.example/001.webp')).toBe(false);
    expect(isSameOriginPath('images/001.webp')).toBe(false);
  });
  it('fails the build for a session or place picture on another address, such as R2', () => {
    expect(() => sessionPicture({ image: 'https://media.example/001.webp', image_alt: 'A pale shoreline' })).toThrow(/own address/);
    expect(() => placePictures([{ id: 'a', image: { src: '//media.example/a.webp', alt: 'A' } }])).toThrow(/place a/);
  });
  const places = { 'the-cove': { src: '/images/places/the-cove.webp', alt: 'The cove at sunset' } };
  it("shows the picture of today's session's place", () => {
    const list: SessionInfo[] = [{ ...s('001', 1), place: 'the-cove' }, { ...s('002', 8), place: 'pine-path' }];
    expect(placePicture(todaysSession(list, 3), places)?.src).toBe('/images/places/the-cove.webp');
  });
  it('shows no picture when the place has none yet, or the session names no place', () => {
    expect(placePicture({ ...s('002', 8), place: 'pine-path' }, places)).toBeUndefined();
    expect(placePicture(s('003', 9), places)).toBeUndefined();
    expect(placePicture(undefined, places)).toBeUndefined();
  });
  it('lists only the places that have a picture with alt text', () => {
    expect(placePictures([{ id: 'a', image: { src: '/a.webp', alt: 'A' } }, { id: 'b' }, { id: 'c', image: { src: '/c.webp' } }])).toEqual({ a: { src: '/a.webp', alt: 'A' } });
  });
  it("finds a day's place in the real curriculum, and none for day 0 or an unlisted day", () => {
    expect(placeForDay(curriculum, 1)).toBe('the-cove');
    expect(placeForDay(curriculum, 0)).toBeUndefined();
    expect(placeForDay(curriculum, 2)).toBeUndefined();
  });
  it("shows the picture of day 1's curriculum place when the script names none", () => {
    const session: SessionInfo = { ...s('001', 1), place: placeForDay(curriculum, 1) };
    expect(placePicture(session, places)?.alt).toBe('The cove at sunset');
  });
});

describe('offlineUrls', () => {
  const pic = (src: string) => ({ src, alt: 'A shoreline' });
  it('saves the page, audio and a same-origin picture', () => {
    expect(offlineUrls('/sessions/a/', { audio: '/audio/a.mp3', image: pic('/images/sessions/a.webp') })).toEqual(['/sessions/a/', '/audio/a.mp3', '/images/sessions/a.webp']);
  });
  it('leaves out a missing or other-origin picture', () => {
    expect(offlineUrls('/sessions/a/', { audio: '/audio/a.mp3' })).toEqual(['/sessions/a/', '/audio/a.mp3']);
    expect(offlineUrls('/sessions/a/', { audio: '/audio/a.mp3', image: pic('https://media.example/a.webp') })).toEqual(['/sessions/a/', '/audio/a.mp3']);
    expect(offlineUrls('/sessions/a/', { audio: '/audio/a.mp3', image: pic('//media.example/a.webp') })).toEqual(['/sessions/a/', '/audio/a.mp3']);
  });
});

describe('session length shown to listeners', () => {
  const script = '---\nspeech_minutes: 7\n---\n# T\n\nHello. [PAUSE 60 s]\n\nMore. [SILENCE 64 s]\n\nEnd. [PAUSE 3 s]';
  it('adds up every pause and silence directive', () => {
    expect(totalPauseSeconds(script)).toBe(127);
    expect(parseScript(script).pauseSeconds).toBe(127);
  });
  it('includes the pauses, so 7 minutes of speech with long pauses is about 9 minutes', () => {
    const p = parseScript(script);
    expect(sessionMinutes(p.meta.speech_minutes, p.pauseSeconds)).toBe(9);
    expect(Number(p.meta.speech_minutes)).toBe(7); // the lint still sees speech alone
  });
  it('is undefined without a usable speech length', () => {
    expect(sessionMinutes(undefined, 120)).toBeUndefined();
    expect(sessionMinutes('soon', 120)).toBeUndefined();
  });
});
