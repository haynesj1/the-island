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
