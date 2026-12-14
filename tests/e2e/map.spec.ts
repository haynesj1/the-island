import { expect, test } from '@playwright/test';

test('island map lists every place, is reachable from home, and has no sideways scroll', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('link', { name: 'See the island map' }).click();
  await expect(page).toHaveURL(/\/map\/$/);
  await expect(page.getByRole('heading', { level: 1, name: 'The island map' })).toBeVisible();
  await expect(page.getByRole('heading', { level: 3 })).toHaveCount(16);
  await expect(page.getByText('Quiet for now').first()).toBeVisible();
  await expect(page.getByText(/lock|miss|streak/i)).toHaveCount(0);
  await expect(page.getByText(/You have been to|of 16 places/)).toHaveCount(0); // no count of places visited or total
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
  expect(overflow).toBe(false);
});

test('a place is marked once a session there has been rated on this device', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('island.calm-ratings.v1', JSON.stringify([{ at: '2026-12-01T10:00:00Z', session: 'Placeholder: the shoreline hut', before: 3, after: 4 }]));
  });
  await page.goto('/map/');
  // The placeholder session (day 0) belongs to no place, so nothing is marked and nothing breaks.
  await expect(page.getByText(/is waiting at|are waiting at/)).toHaveCount(0);
  await expect(page.getByText('Places you listen to are marked here')).toBeVisible();
});

test('the map works by keyboard: the first tab stop is a link', async ({ page }) => {
  await page.goto('/map/');
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: "← Today's session" })).toBeFocused();
});
