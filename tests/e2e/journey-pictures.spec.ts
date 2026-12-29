import { expect, test, type Page } from '@playwright/test';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * Portfolio-ops decision 0027, build 4 (issue #135): the vision's core journey (docs/journeys/) followed on
 * the built site served on 127.0.0.1, with every screen photographed at 375 and 1280 px, so a pull request's
 * screens can be compared with their spec. Runs only with SCREENS=1 (.github/workflows/screens.yml; the
 * config then builds the site and serves it with `astro preview` on 127.0.0.1); every other run skips it
 * and writes nothing.
 *
 * Test data only. No session is released yet, so the journey uses the fixture pages the other specs use
 * (/player-check/, /picture-check/ and /picture-check/session/), their fixture picture, and silent audio
 * made here. Every request to another host is blocked and fails the journey; the share endpoint stays the
 * test address the config builds with, and Share is never tapped. Service workers are blocked so that no
 * request passes the filter unseen (offline use is covered by the smoke, install and sessions specs).
 *
 * Pictures are test-results/screens/<screen>-<width>.png; Playwright empties test-results/ at the start of
 * every run. A failed journey step fails its test, and each width's test fails if one of its screens has
 * no picture, a picture is empty or over 2 MB, or the folder holds more than 40 files.
 */

test.skip(process.env.SCREENS !== '1', 'pictures run only (SCREENS=1, screens.yml)');

const DIR = fileURLToPath(new URL('../../test-results/screens/', import.meta.url));
const WIDTHS = [375, 1280] as const;
const HEIGHT = { 375: 812, 1280: 800 } as const; // the viewports of the two projects every other run uses
const MAX_FILES = 40;
const MAX_BYTES = 2_000_000;
// Every screen the journey photographs, in journey order (also listed in docs/journeys/README.md).
const SCREENS = [
  'home', // 1. Land
  'today-session', // 2. Choose
  'map',
  'session',
  'home-picture',
  'rate-before', // 3. Rate before
  'listen', // 4. Listen
  'rate-after', // 5. Rate after and return
  'close',
  'support',
] as const;
type Screen = (typeof SCREENS)[number];

const PLACES = (JSON.parse(readFileSync(new URL('../../content/places.json', import.meta.url), 'utf8')) as { places: unknown[] }).places.length;
const TAGLINE = 'Short guided escapes to a calm island. Relaxation practice, not therapy.';
const SUPPORT = 'If you need more support';
// A request made on purpose to show that the filter is on. `.invalid` never resolves anywhere.
const BLOCK_CHECK_URL = 'https://blocked-check.invalid/';

/** Silent audio: silent 8 kHz mono 8-bit PCM WAV (length set by the argument), served in place of real session audio. */
function silentWav(seconds: number): Buffer {
  const rate = 8000;
  const n = rate * seconds;
  const b = Buffer.alloc(44 + n, 0x80);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n, 4); b.write('WAVE', 8); b.write('fmt ', 12);
  b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(rate, 24); b.writeUInt32LE(rate, 28); b.writeUInt16LE(1, 32); b.writeUInt16LE(8, 34);
  b.write('data', 36); b.writeUInt32LE(n, 40);
  return b;
}
// Long enough to photograph it playing after a pause and resume, short enough to reach the end.
const SILENCE = silentWav(6);

/** Only the local server: its own origin (scheme, 127.0.0.1 and port), data: URLs and its own blob: URLs. */
function isLocal(url: string, origin: string): boolean {
  if (url.startsWith('data:')) return true;
  try {
    const u = new URL(url);
    return u.origin === origin && !u.username && !u.password;
  } catch {
    return false;
  }
}

/** Checks every screen shares, then one full-page picture of it. */
async function shot(page: Page, screen: Screen, width: number): Promise<void> {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow, `sideways scroll on ${screen} at ${width} px`).toBeLessThanOrEqual(0);
  await expect(page.getByRole('link', { name: SUPPORT }), `${screen}: the support link`).toBeVisible();
  // Lazy pictures load only near the screen: pass over the page once so the full-page picture shows them.
  await page.evaluate(async () => {
    for (let y = 0; y < document.documentElement.scrollHeight; y += window.innerHeight) {
      window.scrollTo(0, y);
      await new Promise((r) => setTimeout(r, 50));
    }
    window.scrollTo(0, 0);
    await document.fonts.ready;
  });
  await page.waitForFunction(() => Array.from(document.images).every((i) => i.complete));
  // A loaded picture is painted only once decoded; without this, some show as empty boxes at 375 px.
  const broken = await page.evaluate(async () => {
    const imgs = Array.from(document.images);
    await Promise.all(imgs.map((i) => i.decode().catch(() => undefined)));
    return imgs.filter((i) => i.naturalWidth === 0).map((i) => i.src);
  });
  expect(broken, `${screen}: pictures that did not load`).toEqual([]);
  await page.screenshot({ path: join(DIR, `${screen}-${width}.png`), fullPage: true, animations: 'disabled' });
}

/** The folder after this width's journey: every screen at this width, at most 40 files, each at most 2 MB. */
function checkPictures(width: number): void {
  expect(SCREENS.length * WIDTHS.length, 'pictures planned').toBeLessThanOrEqual(MAX_FILES);
  const files = readdirSync(DIR);
  expect(files.length, 'files in test-results/screens/').toBeLessThanOrEqual(MAX_FILES);
  const name = new RegExp(`^(${SCREENS.join('|')})-(${WIDTHS.join('|')})\\.png$`);
  for (const f of files) {
    expect(f, 'a planned <screen>-<width>.png').toMatch(name);
    const bytes = statSync(join(DIR, f)).size;
    expect(bytes, `${f} bytes`).toBeGreaterThan(0);
    expect(bytes, `${f} bytes`).toBeLessThanOrEqual(MAX_BYTES);
  }
  for (const s of SCREENS) expect(files, `${s}-${width}.png`).toContain(`${s}-${width}.png`);
}

for (const width of WIDTHS) {
  test.describe(`${width} px`, () => {
    test.use({ viewport: { width, height: HEIGHT[width] }, serviceWorkers: 'block' });

    test(`the core journey at ${width} px`, async ({ page, context, baseURL }) => {
      test.setTimeout(120_000);
      const origin = new URL(baseURL!).origin;
      const blocked: string[] = [];
      const pageErrors: string[] = [];
      const failures: string[] = [];
      await context.route('**/*', (route) => {
        const url = route.request().url();
        if (isLocal(url, origin) && new URL(url).pathname === '/fixture-silence.wav') {
          return route.fulfill({ status: 200, contentType: 'audio/wav', body: SILENCE });
        }
        if (isLocal(url, origin)) return route.continue();
        if (url !== BLOCK_CHECK_URL) blocked.push(url);
        return route.abort('blockedbyclient');
      });
      page.on('pageerror', (e) => pageErrors.push(`${page.url()}: ${e.message}`));
      page.on('response', (r) => {
        if (r.url().startsWith(origin) && r.status() >= 400) failures.push(`${r.url()}: HTTP ${r.status()}`);
      });
      page.on('requestfailed', (r) => {
        const why = r.failure()?.errorText ?? 'failed';
        // ERR_ABORTED is the journey leaving a page while it still loads, not a fault of the site.
        if (r.url().startsWith(origin) && why !== 'net::ERR_ABORTED') failures.push(`${r.url()}: ${why}`);
      });
      const status = page.getByRole('status');

      await test.step('Journey 1: land', async () => {
        await page.goto('/');
        const name = page.getByRole('heading', { level: 1, name: 'The Island' });
        const tagline = page.getByText(TAGLINE);
        await expect(name).toBeVisible();
        await expect(tagline).toBeVisible();
        // "Understand in five seconds": the name and what it is and isn't are on the first screen.
        for (const el of [name, tagline]) {
          const box = await el.boundingBox();
          expect(box && box.y + box.height, 'below the first screen').toBeLessThanOrEqual(HEIGHT[width]);
        }
        await shot(page, 'home', width);
        const outcome = await page.evaluate((u) => fetch(u).then(() => 'loaded', () => 'blocked'), BLOCK_CHECK_URL);
        expect(outcome, `a request to ${BLOCK_CHECK_URL}`).toBe('blocked');
      });

      await test.step('Journey 2: choose', async () => {
        await expect(page.getByRole('heading', { name: "Today's session" })).toBeVisible();
        await page.getByRole('link', { name: "Open today's session" }).click();
        await expect(page).toHaveURL(/\/sessions\/[a-z0-9-]+\/$/);
        await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
        await expect(page.getByRole('button', { name: 'Eyes open' })).toBeVisible();
        await shot(page, 'today-session', width);

        await page.getByRole('link', { name: 'Island map' }).click();
        await expect(page).toHaveURL(/\/map\/$/);
        await expect(page.getByRole('heading', { level: 1, name: 'The island map' })).toBeVisible();
        await expect(page.getByRole('heading', { level: 3 })).toHaveCount(PLACES);
        await expect(page.getByText(/lock|miss|streak/i)).toHaveCount(0);
        await shot(page, 'map', width);

        // No released session has a picture yet: the real session page, fed the fixture session.
        await page.goto('/picture-check/session/');
        await expect(page.getByRole('heading', { level: 1 })).toContainText('Fixture session');
        await expect(page.locator('figure.picture img')).toHaveAttribute('alt', "A session's own fixture picture");
        await expect(page.getByText('AI-generated image')).toBeVisible();
        await expect(page.getByRole('button', { name: 'Eyes open' })).toBeVisible();
        await expect(page.getByText('Transcript', { exact: true })).toBeVisible();
        await expect(page.getByRole('link', { name: 'Island map' })).toBeVisible();
        await shot(page, 'session', width);

        // Today's card with its place picture: the real card, fed the fixture picture.
        await page.goto('/picture-check/');
        await expect(page.locator('figure.picture img')).toHaveAttribute('alt', 'A pale fixture shoreline');
        await expect(page.getByRole('link', { name: "Open today's session" })).toBeVisible();
        await shot(page, 'home-picture', width);
      });

      await test.step('Journey 3: rate before (fixture player)', async () => {
        await page.goto('/player-check/');
        const question = page.getByRole('group', { name: /How calm do you feel right now\?/ });
        await expect(question.getByRole('button')).toHaveCount(5);
        await expect(page.getByText('This is optional, and you can skip it.')).toBeVisible();
        // Skippable: the session can start without a rating.
        await expect(page.getByRole('button', { name: 'Eyes open' })).toBeEnabled();
        await question.getByRole('button', { name: '2 of 5' }).click();
        await expect(question.getByRole('button', { name: '2 of 5' })).toHaveAttribute('aria-pressed', 'true');
        await shot(page, 'rate-before', width);
      });

      await test.step('Journey 4: listen (fixture player, silent audio)', async () => {
        await expect(page.getByRole('button', { name: 'Eyes open' })).toBeVisible();
        await page.getByRole('button', { name: 'Eyes closed' }).click();
        const pause = page.getByRole('button', { name: 'Pause' });
        await expect(pause, 'audio starts within two seconds').toBeVisible({ timeout: 2000 });
        await expect(pause).toBeFocused();
        // Screen off cannot be shown in a browser; the lock-screen controls it relies on are registered.
        expect(await page.evaluate(() => navigator.mediaSession.metadata?.title)).toBe('Fixture session');
        await pause.click();
        await expect(page.getByRole('status').filter({ hasText: 'Paused' })).toBeVisible();
        const t1 = await page.evaluate(() => document.querySelector('audio')!.currentTime);
        await page.getByRole('button', { name: 'Play', exact: true }).click();
        await expect(page.getByRole('button', { name: 'Pause' })).toBeVisible();
        await expect.poll(() => page.evaluate(() => document.querySelector('audio')!.currentTime)).toBeGreaterThan(t1);
        await shot(page, 'listen', width);
      });

      await test.step('Journey 5: rate after and return', async () => {
        await expect(page.getByText('How calm do you feel now?')).toBeVisible({ timeout: 15_000 });
        await expect(status).toContainText('The session has finished.');
        await expect(page.getByRole('button', { name: 'Skip' })).toBeVisible();
        await shot(page, 'rate-after', width);

        await page.getByRole('button', { name: '4 of 5' }).click();
        await expect(status).toContainText('Thank you for taking this time. Come back whenever you like.');
        // Progress lives on the device: the two numbers are kept here, with no account.
        const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('island.calm-ratings.v1') ?? '[]'));
        expect(stored).toHaveLength(1);
        expect(stored[0]).toMatchObject({ before: 2, after: 4 });
        await expect(page.getByText('1 rating saved on this device only.')).toBeVisible();
        // The share line appears, and nothing is sent unless Share is tapped (it never is here).
        await expect(page.getByText('Share these two numbers anonymously?')).toBeVisible();
        await expect(page.getByRole('button', { name: 'Not now' })).toBeVisible();
        await shot(page, 'close', width);
        expect(blocked, 'requests to other hosts').toEqual([]);

        await page.getByRole('link', { name: SUPPORT }).click();
        await expect(page).toHaveURL(/\/support\/?$/);
        await expect(page.getByRole('heading', { level: 1, name: SUPPORT })).toBeVisible();
        await shot(page, 'support', width);

        // The fixture session belongs to no place, so nothing on the map can be marked yet.
        await page.goto('/map/');
        await expect(page.getByRole('heading', { level: 1, name: 'The island map' })).toBeVisible();
        await expect(page.getByText('Places you listen to are marked here')).toBeVisible();
        await expect(page.getByText(/lock|miss|streak/i)).toHaveCount(0);
      });

      await test.step('Nothing left 127.0.0.1, and no page error or failed request', async () => {
        expect(blocked, 'requests to other hosts').toEqual([]);
        expect(pageErrors, 'page errors').toEqual([]);
        expect(failures, 'failed requests to the local server').toEqual([]);
      });

      await test.step(`Pictures: every screen at ${width} px, at most 40 files, none over 2 MB`, async () => {
        checkPictures(width);
      });
    });
  });
}
