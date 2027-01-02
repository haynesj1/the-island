import { expect, test } from '@playwright/test';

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

test('asks eyes open or closed, then plays, pauses and resumes', async ({ page }) => {
  await page.route('**/fixture-silence.wav', (route) =>
    route.fulfill({ status: 200, contentType: 'audio/wav', body: silentWav(60) }),
  );
  await page.goto('/player-check/');
  await expect(page.getByText('eyes open or closed')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Eyes open' })).toBeVisible();
  await page.getByRole('button', { name: 'Eyes closed' }).click();

  const pause = page.getByRole('button', { name: 'Pause' });
  await expect(pause).toBeVisible({ timeout: 2000 });
  await expect(page.getByRole('button', { name: 'Pause' })).toBeFocused();

  await pause.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('status').filter({ hasText: 'Paused' })).toBeVisible();
  const t1 = await page.evaluate(() => document.querySelector('audio')!.currentTime);

  await page.getByRole('button', { name: 'Play' }).click();
  await expect(page.getByRole('button', { name: 'Pause' })).toBeVisible();
  await expect.poll(() => page.evaluate(() => document.querySelector('audio')!.currentTime)).toBeGreaterThan(t1);

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
  expect(overflow).toBe(false);
});

test('registers Media Session handlers for background playback', async ({ page }) => {
  await page.route('**/fixture-silence.wav', (route) =>
    route.fulfill({ status: 200, contentType: 'audio/wav', body: silentWav(60) }),
  );
  await page.goto('/player-check/');
  await page.getByRole('button', { name: 'Eyes open' }).click();
  await expect(page.getByRole('button', { name: 'Pause' })).toBeVisible();
  const title = await page.evaluate(() => navigator.mediaSession.metadata?.title);
  expect(title).toBe('Fixture session');
});

const WAV = (route: import('@playwright/test').Route) =>
  route.fulfill({ status: 200, contentType: 'audio/wav', body: silentWav(1) });

test('rate before, listen to the end, rate after; stored on the device and clearable', async ({ page }) => {
  await page.route('**/fixture-silence.wav', WAV);
  await page.goto('/player-check/');
  await page.getByRole('button', { name: '2 of 5' }).click();
  await expect(page.getByRole('button', { name: '2 of 5' })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Eyes open' }).click();
  await expect(page.getByText('How calm do you feel now?')).toBeVisible({ timeout: 10_000 });
  // The end of the session and the question are announced to screen readers, as the finish message was before.
  await expect(page.getByRole('status')).toContainText('The session has finished. How calm do you feel now?');
  await page.getByRole('button', { name: '4 of 5' }).click();
  await expect(page.getByRole('status')).toContainText('Thank you');
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('island.calm-ratings.v1')!));
  expect(stored).toHaveLength(1);
  expect(stored[0]).toMatchObject({ before: 2, after: 4 });
  await expect(page.getByText('1 rating saved on this device only.')).toBeVisible();
  await page.getByRole('button', { name: 'Clear my ratings' }).click();
  expect(await page.evaluate(() => localStorage.getItem('island.calm-ratings.v1'))).toBeNull();
});

test('skipping both ratings is fine and stores nothing', async ({ page }) => {
  await page.route('**/fixture-silence.wav', WAV);
  await page.goto('/player-check/');
  await page.getByRole('button', { name: 'Eyes closed' }).click();
  await expect(page.getByRole('button', { name: 'Skip' })).toBeVisible({ timeout: 10_000 });
  await page.getByRole('button', { name: 'Skip' }).click();
  await expect(page.getByRole('status')).toContainText('Thank you');
  expect(await page.evaluate(() => localStorage.getItem('island.calm-ratings.v1'))).toBeNull();
});

test.describe('anonymous share of the two numbers', () => {
  async function rateAndFinish(page: import('@playwright/test').Page, requests: string[]) {
    await page.route('**/fixture-silence.wav', WAV);
    await page.route('https://share.example.test/**', (route) => {
      requests.push(route.request().method());
      return route.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*' } });
    });
    await page.goto('/player-check/');
    await page.getByRole('button', { name: '2 of 5' }).click();
    await page.getByRole('button', { name: 'Eyes open' }).click();
    await expect(page.getByText('How calm do you feel now?')).toBeVisible({ timeout: 10_000 });
    await page.getByRole('button', { name: '4 of 5' }).click();
  }

  test('no request is made before Share is tapped, and Not now sends nothing', async ({ page }) => {
    const requests: string[] = [];
    await rateAndFinish(page, requests);
    await expect(page.getByText('Share these two numbers anonymously?')).toBeVisible();
    await page.waitForTimeout(500);
    expect(requests).toEqual([]);
    await page.getByRole('button', { name: 'Not now' }).click();
    await expect(page.getByText('Share these two numbers anonymously?')).toBeHidden();
    await page.waitForTimeout(300);
    expect(requests).toEqual([]);
  });

  test('Share sends one request with only the three numbers; a failure shows nothing', async ({ page }) => {
    let body = '';
    await page.route('**/fixture-silence.wav', WAV);
    await page.route('https://share.example.test/**', (route) => {
      if (route.request().method() === 'POST') body = route.request().postData() ?? '';
      return route.abort();
    });
    await page.goto('/player-check/');
    await page.getByRole('button', { name: '2 of 5' }).click();
    await page.getByRole('button', { name: 'Eyes open' }).click();
    await expect(page.getByText('How calm do you feel now?')).toBeVisible({ timeout: 10_000 });
    await page.getByRole('button', { name: '4 of 5' }).click();
    await page.getByRole('button', { name: 'Share', exact: true }).click();
    await expect.poll(() => body).not.toBe('');
    expect(JSON.parse(body)).toEqual({ day: 3, before: 2, after: 4 });
    await expect(page.getByRole('alert')).toHaveCount(0);
    await expect(page.getByText('1 rating saved on this device only.')).toBeVisible();
  });

  test('the setting is kept on the device', async ({ page }) => {
    await page.goto('/player-check/');
    await page.getByLabel('Ask to share my calm numbers').uncheck();
    expect(await page.evaluate(() => localStorage.getItem('island.share-ask.v1'))).toBe('off');
    await page.reload();
    await expect(page.getByLabel('Ask to share my calm numbers')).not.toBeChecked();
  });

  test('with the setting off the question never appears', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('island.share-ask.v1', 'off'));
    await rateAndFinish(page, []);
    await expect(page.getByText('Thank you')).toBeVisible();
    await expect(page.getByText('Share these two numbers anonymously?')).toBeHidden();
  });
  test('opting out in this visit holds even when the device cannot store the choice', async ({ page }) => {
    await page.addInitScript(() => {
      Storage.prototype.setItem = function () {
        throw new Error('blocked');
      };
    });
    await page.route('**/fixture-silence.wav', WAV);
    await page.goto('/player-check/');
    await page.getByLabel('Ask to share my calm numbers').uncheck();
    await page.getByRole('button', { name: '2 of 5' }).click();
    await page.getByRole('button', { name: 'Eyes open' }).click();
    await expect(page.getByText('How calm do you feel now?')).toBeVisible({ timeout: 10_000 });
    await page.getByRole('button', { name: '4 of 5' }).click();
    await expect(page.getByText('Thank you')).toBeVisible();
    await expect(page.getByText('Share these two numbers anonymously?')).toBeHidden();
  });
});

test.describe('listening screen: inside the painting', () => {
  const sizes = [{ width: 375, height: 812 }, { width: 1280, height: 800 }];
  for (const viewport of sizes) {
    test(`the painting fills the screen and the button stays in sight at ${viewport.width} px`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await page.route('**/fixture-silence.wav', (route) => route.fulfill({ status: 200, contentType: 'audio/wav', body: silentWav(120) }));
      await page.goto('/picture-check/session/');
      await page.getByRole('button', { name: 'Eyes open' }).click();
      const pause = page.getByRole('button', { name: 'Pause' });
      await expect(pause).toBeVisible({ timeout: 2000 });
      await expect(pause).toBeFocused();

      const img = page.locator('.stage img.painting');
      await expect(img).toBeVisible();
      expect(await img.boundingBox()).toMatchObject({ x: 0, y: 0, width: viewport.width, height: viewport.height });

      const box = (await pause.boundingBox())!;
      expect(box.width).toBeGreaterThanOrEqual(72);
      expect(box.height).toBeGreaterThanOrEqual(72);
      expect(box.y).toBeGreaterThan(viewport.height / 2);
      expect(box.y + box.height).toBeLessThanOrEqual(viewport.height);

      await expect(page.locator('.stage').getByRole('heading', { name: 'The Cove' })).toBeVisible();
      await expect(page.locator('.stage .left')).toContainText('minutes left');
      await expect(page.getByRole('link', { name: /Back to the island/ })).toBeVisible();
      await expect(page.locator('.stage').getByText('AI-generated image')).toBeVisible();
      // Nothing else is on the screen: the page behind is out of reach.
      expect(await page.getByRole('link', { name: 'Island map' }).evaluate((e) => (e as HTMLElement).matches(':is([inert], [inert] *)'))).toBe(true);
      expect(await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth)).toBe(false);

      // Pausing changes only the button and the word "Paused".
      const before = await pause.boundingBox();
      await pause.click();
      await expect(page.locator('.stage .left')).toContainText('Paused · About');
      const play = page.getByRole('button', { name: 'Play' });
      await expect(play).toBeVisible();
      expect(await play.boundingBox()).toEqual(before);
      await expect(img).toBeVisible();
    });
  }

  test('with saved ratings, the clear button is not reachable behind the painting', async ({ page }) => {
    await page.route('**/fixture-silence.wav', (route) => route.fulfill({ status: 200, contentType: 'audio/wav', body: silentWav(120) }));
    await page.goto('/player-check/');
    await page.evaluate(() => localStorage.setItem('island.calm-ratings.v1', JSON.stringify([{ at: new Date().toISOString(), session: 'x', before: 2, after: 4 }])));
    await page.reload();
    await expect(page.getByRole('button', { name: 'Clear my ratings' })).toBeVisible();
    await page.getByRole('button', { name: 'Eyes open' }).click();
    await expect(page.getByRole('button', { name: 'Pause' })).toBeVisible({ timeout: 2000 });
    await expect(page.getByRole('button', { name: 'Clear my ratings' })).toHaveCount(0);
  });

  test('a session without a picture still plays on the page colour', async ({ page }) => {
    await page.route('**/fixture-silence.wav', (route) => route.fulfill({ status: 200, contentType: 'audio/wav', body: silentWav(120) }));
    await page.goto('/player-check/');
    await page.getByRole('button', { name: 'Eyes closed' }).click();
    await expect(page.getByRole('button', { name: 'Pause' })).toBeVisible({ timeout: 2000 });
    await expect(page.locator('.stage img')).toHaveCount(0);
    await expect(page.locator('.stage')).toBeVisible();
  });

  const SCREENS = [
    { name: '375x812', width: 375, height: 812 },
    { name: '1280x800', width: 1280, height: 800 },
    { name: '375x553, a small phone with the browser bars showing', width: 375, height: 553 },
    { name: '812x375, a phone held sideways', width: 812, height: 375 },
  ];
  for (const scheme of ['light', 'dark'] as const) {
    for (const screen of SCREENS) {
      test(`the words on the painting meet AA contrast over the lightest painting, in ${scheme}, at ${screen.name}`, async ({ page }) => {
        await page.route('**/fixture-silence.wav', (route) => route.fulfill({ status: 200, contentType: 'audio/wav', body: silentWav(120) }));
        await page.setViewportSize({ width: screen.width, height: screen.height });
        await page.emulateMedia({ colorScheme: scheme });
        await page.goto('/picture-check/session/');
        await page.getByRole('button', { name: 'Eyes open' }).click();
        await expect(page.getByRole('button', { name: 'Pause' })).toBeVisible();
        await page.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished.catch(() => {}))));
        // Worst case: a pure white painting under the darkened part. Hide the words, then sample the backdrop across each text's whole box.
        await page.evaluate(() => {
          (document.querySelector('.stage img') as HTMLElement).style.display = 'none';
          (document.querySelector('.stage') as HTMLElement).style.background = '#fff';
          (document.querySelector('.stage .words') as HTMLElement).style.visibility = 'hidden';
        });
        const targets = [
          { sel: '.stage .place', min: 3 }, // large text
          { sel: '.stage .left', min: 4.5 },
        ];
        const shot = (await page.screenshot()).toString('base64');
        for (const { sel, min } of targets) {
          const box = (await page.locator(sel).boundingBox())!;
          const fgColor = await page.locator(sel).evaluate((e) => getComputedStyle(e).color);
          const result = await page.evaluate(
            async ({ shot, box, fgColor }) => {
              const img = new Image();
              img.src = `data:image/png;base64,${shot}`;
              await img.decode();
              const c = document.createElement('canvas');
              c.width = img.width; c.height = img.height;
              const ctx = c.getContext('2d')!;
              ctx.drawImage(img, 0, 0);
              const lum = (rgb: number[]) => {
                const [r, g, b] = rgb.map((v) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; });
                return 0.2126 * r + 0.7152 * g + 0.0722 * b;
              };
              const fg = lum((fgColor.match(/\d+/g) ?? []).slice(0, 3).map(Number));
              let worst = Infinity;
              for (let i = 0; i <= 4; i++) {
                for (let j = 0; j <= 4; j++) {
                  const x = Math.min(img.width - 1, Math.round(box.x + (box.width * i) / 4));
                  const y = Math.min(img.height - 1, Math.round(box.y + (box.height * j) / 4));
                  const bg = lum(Array.from(ctx.getImageData(x, y, 1, 1).data.slice(0, 3)));
                  const [hi, lo] = [fg, bg].sort((a, b) => b - a);
                  worst = Math.min(worst, (hi + 0.05) / (lo + 0.05));
                }
              }
              return worst;
            },
            { shot, box, fgColor },
          );
          expect(result, `${scheme} ${screen.name} ${sel}`).toBeGreaterThanOrEqual(min);
        }
      });
    }
  }

  test("the place's name is shown on the painting", async ({ page }) => {
    await page.route('**/fixture-silence.wav', (route) => route.fulfill({ status: 200, contentType: 'audio/wav', body: silentWav(60) }));
    await page.goto('/picture-check/session/');
    await page.getByRole('button', { name: 'Eyes open' }).click();
    await expect(page.locator('.stage .place')).toHaveText('The Cove');
  });

  test('a session with no place shows its title on the painting', async ({ page }) => {
    await page.route('**/fixture-silence.wav', (route) => route.fulfill({ status: 200, contentType: 'audio/wav', body: silentWav(60) }));
    await page.goto('/player-check/');
    await page.getByRole('button', { name: 'Eyes closed' }).click();
    await expect(page.locator('.stage .place')).toHaveText('Fixture session');
  });

  for (const scheme of ['light', 'dark'] as const) {
    test(`keyboard focus over the painting is drawn in the light paper colour, in ${scheme}`, async ({ page }) => {
      await page.route('**/fixture-silence.wav', (route) => route.fulfill({ status: 200, contentType: 'audio/wav', body: silentWav(120) }));
      await page.emulateMedia({ colorScheme: scheme });
      await page.goto('/picture-check/session/');
      await page.getByRole('button', { name: 'Eyes open' }).click();
      const pause = page.getByRole('button', { name: 'Pause' });
      await expect(pause).toBeVisible();
      await pause.focus();
      await page.keyboard.press('Shift+Tab');
      await page.keyboard.press('Tab');
      await expect(pause).toBeFocused();
      const [outline, words] = await Promise.all([
        pause.evaluate((e) => getComputedStyle(e).outlineColor),
        page.locator('.stage .place').evaluate((e) => getComputedStyle(e).color),
      ]);
      expect(outline).toBe(words);
      const link = page.getByRole('link', { name: /Back to the island/ });
      await link.focus();
      expect(await link.evaluate((e) => getComputedStyle(e).outlineColor)).toBe(words);
    });
  }

  test('focus lands on the play and pause button after Eyes closed', async ({ page }) => {
    await page.route('**/fixture-silence.wav', (route) => route.fulfill({ status: 200, contentType: 'audio/wav', body: silentWav(60) }));
    await page.goto('/player-check/');
    await page.getByRole('button', { name: 'Eyes closed' }).click();
    await expect(page.getByRole('button', { name: /^(Pause|Starting…)$/ })).toBeFocused();
  });
});

test.describe('when the sound is late or stops', () => {
  test.use({ serviceWorkers: 'block' }); // so the test's own answers are used for every request for the sound
  test('a sound that never arrives is said so, and the button tries again', async ({ page }) => {
    let fresh = false; // after the button is pressed, the sound comes
    await page.route('**/fixture-silence.wav', (route) => {
      if (!fresh) return; // never answered: no sound arrives
      return route.fulfill({ status: 200, contentType: 'audio/wav', body: silentWav(60) });
    });
    await page.goto('/player-check/');
    await page.getByRole('button', { name: 'Eyes open' }).click();
    await expect(page.getByRole('status').filter({ hasText: 'Sound is late' })).toBeVisible({ timeout: 15_000 });
    fresh = true;
    await page.getByRole('button', { name: 'Play' }).click();
    await expect(page.getByRole('button', { name: 'Pause' })).toBeVisible({ timeout: 5000 });
    await expect(page.getByRole('status')).not.toContainText('Sound ');
  });

  test('a sound that stops part way is said so, and the button carries on', async ({ page }) => {
    await page.route('**/fixture-silence.wav', (route) =>
      route.fulfill({ status: 200, contentType: 'audio/wav', body: silentWav(60) }),
    );
    await page.goto('/player-check/');
    await page.getByRole('button', { name: 'Eyes open' }).click();
    await expect(page.getByRole('button', { name: 'Pause' })).toBeVisible();
    await expect.poll(() => page.evaluate(() => document.querySelector('audio')!.currentTime)).toBeGreaterThan(2);
    // The sound stops without the player being told: the element still counts as playing, but its time no longer moves.
    await page.evaluate(() => { document.querySelector('audio')!.playbackRate = 0; });
    await expect(page.getByRole('status').filter({ hasText: 'Sound stopped' })).toBeVisible({ timeout: 15_000 });
    await page.getByRole('button', { name: 'Play' }).click();
    await expect(page.getByRole('button', { name: 'Pause' })).toBeVisible({ timeout: 5000 });
    await expect(page.getByRole('status')).not.toContainText('Sound ');
    // It carried on from where it stopped rather than from the start.
    await expect.poll(() => page.evaluate(() => document.querySelector('audio')!.currentTime)).toBeGreaterThan(2);
  });

  test('an error part way keeps the listening screen and the place, and the button carries on', async ({ page }) => {
    await page.route('**/fixture-silence.wav', (route) =>
      route.fulfill({ status: 200, contentType: 'audio/wav', headers: { 'Accept-Ranges': 'bytes' }, body: silentWav(60) }),
    );
    await page.goto('/player-check/');
    await page.getByRole('button', { name: 'Eyes open' }).click();
    await expect(page.getByRole('button', { name: 'Pause' })).toBeVisible();
    await expect.poll(() => page.evaluate(() => document.querySelector('audio')!.currentTime)).toBeGreaterThan(4);
    // The browser reports an error part way through.
    await page.evaluate(() => { const a = document.querySelector('audio')!; a.pause(); a.dispatchEvent(new Event('error')); });
    await expect(page.getByRole('status').filter({ hasText: 'Sound stopped' })).toBeVisible();
    await expect(page.getByRole('alert')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Try again' })).toHaveCount(0);
    await page.getByRole('button', { name: 'Play' }).click();
    await expect(page.getByRole('button', { name: 'Pause' })).toBeVisible({ timeout: 5000 });
    await expect.poll(() => page.evaluate(() => document.querySelector('audio')!.currentTime), { timeout: 2000 }).toBeGreaterThan(3.5);
  });

  test('a retry that fails keeps the screen and the place, and a later retry carries on', async ({ page }) => {
    let mode: 'ok' | 'fail' = 'ok';
    await page.route('**/fixture-silence.wav', (route) => {
      if (mode === 'fail') return route.abort();
      const body = silentWav(60);
      const m = /bytes=(\d+)-(\d*)/.exec(route.request().headers()['range'] ?? '');
      if (!m) return route.fulfill({ status: 200, contentType: 'audio/wav', headers: { 'Accept-Ranges': 'bytes' }, body });
      const from = Number(m[1]);
      const to = m[2] ? Number(m[2]) : body.length - 1;
      return route.fulfill({
        status: 206, contentType: 'audio/wav', body: body.subarray(from, to + 1),
        headers: { 'Accept-Ranges': 'bytes', 'Content-Range': `bytes ${from}-${to}/${body.length}` },
      });
    });
    await page.goto('/player-check/');
    await page.getByRole('button', { name: 'Eyes open' }).click();
    await expect(page.getByRole('button', { name: 'Pause' })).toBeVisible();
    await expect.poll(() => page.evaluate(() => document.querySelector('audio')!.currentTime)).toBeGreaterThan(4);
    await page.evaluate(() => { document.querySelector('audio')!.playbackRate = 0; });
    await expect(page.getByRole('status').filter({ hasText: 'Sound stopped' })).toBeVisible({ timeout: 15_000 });
    mode = 'fail'; // the retry cannot load the sound
    await page.getByRole('button', { name: 'Play' }).click();
    await expect(page.getByRole('status').filter({ hasText: 'Sound stopped' })).toBeVisible();
    await expect(page.getByRole('alert')).toHaveCount(0);
    mode = 'ok';
    await page.getByRole('button', { name: 'Play' }).click();
    await expect(page.getByRole('button', { name: 'Pause' })).toBeVisible({ timeout: 5000 });
    await expect.poll(() => page.evaluate(() => document.querySelector('audio')!.currentTime), { timeout: 2000 }).toBeGreaterThan(3.5);
  });

  test('at 375px the place name stays still when the words appear', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 700 });
    let fresh = false;
    await page.route('**/fixture-silence.wav', (route) => {
      if (!fresh) return;
      return route.fulfill({ status: 200, contentType: 'audio/wav', body: silentWav(60) });
    });
    await page.goto('/player-check/');
    await page.getByRole('button', { name: 'Eyes open' }).click();
    const place = page.locator('.stage .place');
    await expect(place).toBeVisible();
    const before = (await place.boundingBox())!.y;
    await expect(page.getByRole('status').filter({ hasText: 'Sound is late' })).toBeVisible({ timeout: 15_000 });
    expect((await place.boundingBox())!.y).toBe(before);
    fresh = true;
    await page.getByRole('button', { name: 'Play' }).click();
    await expect(page.getByRole('button', { name: 'Pause' })).toBeVisible({ timeout: 5000 });
    expect((await place.boundingBox())!.y).toBe(before);
  });

  test('two retries in a row still carry on from where the sound first stopped', async ({ page }) => {
    let mode: 'ok' | 'hang' | 'fail' = 'ok';
    await page.route('**/fixture-silence.wav', (route) => {
      if (mode === 'hang') return; // no answer: no metadata arrives
      // Answers a range request as a real server does, so the sound can be moved to a later place.
      const body = silentWav(60);
      const m = /bytes=(\d+)-(\d*)/.exec(route.request().headers()['range'] ?? '');
      if (!m) return route.fulfill({ status: 200, contentType: 'audio/wav', headers: { 'Accept-Ranges': 'bytes' }, body });
      const from = Number(m[1]);
      const to = m[2] ? Number(m[2]) : body.length - 1;
      return route.fulfill({
        status: 206, contentType: 'audio/wav', body: body.subarray(from, to + 1),
        headers: { 'Accept-Ranges': 'bytes', 'Content-Range': `bytes ${from}-${to}/${body.length}` },
      });
    });
    await page.goto('/player-check/');
    await page.getByRole('button', { name: 'Eyes open' }).click();
    await expect(page.getByRole('button', { name: 'Pause' })).toBeVisible();
    await expect.poll(() => page.evaluate(() => document.querySelector('audio')!.currentTime)).toBeGreaterThan(4);
    await page.evaluate(() => { document.querySelector('audio')!.playbackRate = 0; });
    await expect(page.getByRole('status').filter({ hasText: 'Sound stopped' })).toBeVisible({ timeout: 15_000 });
    mode = 'hang';
    await page.getByRole('button', { name: 'Play' }).click(); // first retry: nothing comes
    await expect(page.getByRole('status').filter({ hasText: 'Sound is late' })).toBeVisible({ timeout: 15_000 });
    await page.getByRole('button', { name: 'Play' }).click(); // second retry: still nothing, time is already back at zero
    await expect(page.getByRole('status').filter({ hasText: 'Sound is late' })).toBeVisible({ timeout: 15_000 });
    mode = 'ok';
    await page.getByRole('button', { name: 'Play' }).click(); // third: the connection is back
    await expect(page.getByRole('button', { name: 'Pause' })).toBeVisible({ timeout: 5000 });
    // Within two seconds: playing on from the start could not have reached the old place (over 4 s) by then.
    await expect.poll(() => page.evaluate(() => document.querySelector('audio')!.currentTime), { timeout: 2000 }).toBeGreaterThan(3.5);
  });

  test('a planned silence inside a session never shows these words', async ({ page }) => {
    await page.route('**/fixture-silence.wav', (route) =>
      route.fulfill({ status: 200, contentType: 'audio/wav', body: silentWav(60) }),
    );
    await page.goto('/player-check/');
    await page.getByRole('button', { name: 'Eyes open' }).click();
    await expect(page.getByRole('button', { name: 'Pause' })).toBeVisible();
    await page.waitForTimeout(9000); // longer than either wait; this audio is silent throughout
    await expect(page.getByRole('status')).not.toContainText('Sound ');
    await expect(page.getByRole('button', { name: 'Pause' })).toBeVisible();
  });
});
