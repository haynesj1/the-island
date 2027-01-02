import { expect, test } from '@playwright/test';

// The browser's own install conditions: a manifest with name, start_url, standalone display and 192 and 512 icons that load,
// plus an active service worker that handles fetches. The build is served by playwright.config.ts.
test('the built app meets the install conditions', async ({ page, request }) => {
  await page.goto('/');
  const href = await page.locator('link[rel="manifest"]').getAttribute('href');
  expect(href).toBeTruthy();
  const res = await request.get(href!);
  expect(res.ok()).toBe(true);
  const manifest = await res.json();
  expect(manifest.name).toBeTruthy();
  expect(manifest.start_url).toBeTruthy();
  expect(manifest.display).toBe('standalone');
  const sizes = manifest.icons.map((i: { sizes: string }) => i.sizes);
  expect(sizes).toContain('192x192');
  expect(sizes).toContain('512x512');
  for (const icon of manifest.icons) {
    const r = await request.get(icon.src);
    expect(r.ok(), icon.src).toBe(true);
    expect(r.headers()['content-type']).toContain('image/png');
  }
  const worker = await page.evaluate(async () => {
    const reg = await navigator.serviceWorker.ready;
    return { active: !!reg.active, scope: new URL(reg.scope).pathname };
  });
  expect(worker).toEqual({ active: true, scope: '/' });
});

test('after one visit the app opens offline from its start address', async ({ page, context }) => {
  await page.goto('/');
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller) {
      await new Promise((resolve) => navigator.serviceWorker.addEventListener('controllerchange', resolve, { once: true }));
    }
  });
  await context.setOffline(true);
  const manifestStart = await page.evaluate(async () => {
    const m = await (await fetch('/manifest.webmanifest')).json();
    return m.start_url as string;
  });
  await page.goto(manifestStart);
  await expect(page.getByRole('heading', { level: 1, name: 'The Island' })).toBeVisible();
  await expect(page.getByRole('heading', { name: "Today's session" })).toBeVisible();
  await context.setOffline(false);
});

async function controlled(page: import('@playwright/test').Page) {
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller) {
      await new Promise((r) => navigator.serviceWorker.addEventListener('controllerchange', r, { once: true }));
    }
  });
}

test('offline, a page that is not saved says there is no connection instead of showing home', async ({ page, context }) => {
  await page.goto('/');
  await controlled(page);
  await context.setOffline(true);
  await page.goto('/map/');
  await expect(page.getByRole('heading', { level: 1, name: 'No connection right now' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Go to home' })).toBeVisible();
  await expect(page.getByText('Saved on this phone')).toBeHidden();
  // Nothing is saved, so "Try again" must not point to a list that is not there.
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page.locator('#status')).toHaveText('Still no connection. Try again when you are back online.');
  await page.goto('/sessions/placeholder/');
  await expect(page.getByRole('heading', { level: 1, name: 'No connection right now' })).toBeVisible();
  // Back online, one tap opens the page that was asked for.
  await context.setOffline(false);
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'No connection right now' })).toBeHidden();
  await expect(page).toHaveURL(/\/sessions\/placeholder\/$/);
});

test('the no-connection page links to sessions saved on this phone', async ({ page, context }) => {
  await page.goto('/sessions/placeholder/');
  await controlled(page);
  await page.getByRole('button', { name: 'Save for offline' }).click();
  await expect(page.getByRole('button', { name: 'Saved for offline' })).toBeVisible();
  await context.setOffline(true);
  await page.goto('/map/');
  const saved = page.getByRole('region', { name: 'Saved on this phone' }).or(page.locator('#saved'));
  await expect(saved.getByRole('link', { name: /Placeholder/ })).toBeVisible();
  await saved.getByRole('link', { name: /Placeholder/ }).click();
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Placeholder');
  await context.setOffline(false);
});

test('the no-connection page reads a saved title with escaped characters as text, and mentions the list when shown', async ({ page, context }) => {
  await page.goto('/');
  await controlled(page);
  await page.evaluate(async () => {
    const cache = await caches.open('island-sessions-v1');
    await cache.put('/sessions/keepers-path/', new Response('<html><body><h1>The keeper&#39;s path &amp; more</h1></body></html>', { headers: { 'content-type': 'text/html' } }));
  });
  await context.setOffline(true);
  await page.goto('/map/');
  await expect(page.locator('#saved').getByRole('link', { name: "The keeper's path & more" })).toBeVisible();
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page.locator('#status')).toHaveText('Still no connection. Your saved sessions below will open.');
  await context.setOffline(false);
});

test('a saved session opens and plays at once on a connection that answers slowly', async ({ page, context }) => {
  await page.goto('/sessions/placeholder/');
  await controlled(page);
  await page.getByRole('button', { name: 'Save for offline' }).click();
  await expect(page.getByRole('button', { name: 'Saved for offline' })).toBeVisible();
  // Every reply now takes 8 seconds; the files are already on the phone.
  await context.route('**/*', async (route) => {
    await new Promise((r) => setTimeout(r, 8000));
    await route.continue().catch(() => {});
  });
  const started = Date.now();
  await page.goto('/sessions/placeholder/', { waitUntil: 'commit' });
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Placeholder', { timeout: 2000 });
  const status = await page.evaluate(async () => {
    const r = await fetch('/audio/placeholder.wav', { headers: { Range: 'bytes=0-99' } });
    return [r.status, (await r.arrayBuffer()).byteLength];
  });
  expect(status).toEqual([206, 100]);
  expect(Date.now() - started).toBeLessThan(2000);
  await context.unroute('**/*');
});
