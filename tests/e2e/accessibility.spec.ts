import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

// Every page, at both viewports (the two Playwright projects): no automated accessibility violations.
const PAGES = ['/', '/map/', '/support/', '/player-check/', '/picture-check/', '/picture-check/session/', '/sessions/placeholder/'];

for (const path of PAGES) {
  test(`axe finds no violations on ${path}`, async ({ page }) => {
    await page.goto(path);
    await page.waitForLoadState('networkidle');
    // The page fades in over 900 ms; contrast measured mid-fade is not what a listener sees.
    await page.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished.catch(() => {}))));
    const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
    expect(results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([]);
  });
}

test('keyboard reaches every control on the home page with a visible focus ring', async ({ page }) => {
  await page.goto('/');
  await page.waitForLoadState('networkidle');
  const seen: string[] = [];
  for (let i = 0; i < 12; i++) {
    await page.keyboard.press('Tab');
    const info = await page.evaluate(() => {
      const el = document.activeElement as HTMLElement | null;
      if (!el || el === document.body) return null;
      const s = getComputedStyle(el);
      return { name: el.tagName + ':' + (el.textContent || '').trim().slice(0, 30), outline: s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) > 0 };
    });
    if (!info) break;
    expect(info.outline, `no visible focus on ${info.name}`).toBe(true);
    seen.push(info.name);
  }
  expect(seen.length).toBeGreaterThan(0);
});

test('reduced motion switches animation off', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  const name = await page.evaluate(() => getComputedStyle(document.body).animationName);
  expect(name).toBe('none');
});
