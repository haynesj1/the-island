import { expect, test } from '@playwright/test';

test.use({ viewport: { width: 375, height: 700 } });

async function expectPicture(page: import('@playwright/test').Page, alt: string) {
  const fig = page.locator('figure.picture');
  await expect(fig).toHaveCount(1);
  const img = fig.locator('img');
  await expect(img).toHaveAttribute('alt', alt);
  await expect(img).toHaveAttribute('loading', 'lazy');
  await expect(img).toHaveAttribute('width', '1024');
  await expect(fig.getByText('AI-generated image')).toBeVisible();
  await img.scrollIntoViewIfNeeded();
  await expect.poll(() => img.evaluate((el) => (el as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
}

// The home card's picture comes from the place the real curriculum gives day 1; the page has a fixture picture for it.
test("today's card shows its place picture with alt text, a reserved shape and a credit", async ({ page }) => {
  await page.goto('/picture-check/');
  await expectPicture(page, 'A pale fixture shoreline');
});

test("a session page shows the session's own picture with alt text, a reserved shape and a credit", async ({ page }) => {
  await page.goto('/picture-check/session/');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Fixture session');
  await expectPicture(page, "A session's own fixture picture");
});

test('the real home page and session page still open without a picture', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('figure.picture')).toHaveCount(0);
  await page.getByRole('link', { name: "Open today's session" }).click();
  await expect(page.locator('figure.picture')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Eyes open' })).toBeVisible();
});
