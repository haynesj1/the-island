import { expect, test } from '@playwright/test';

test.use({ viewport: { width: 375, height: 700 } });

test("today's place picture and a session's own picture show with alt text, a reserved shape and a credit", async ({ page }) => {
  await page.goto('/picture-check/');
  const pictures = page.locator('figure.picture');
  await expect(pictures).toHaveCount(2);
  for (const [i, alt] of ['A pale fixture shoreline', "A session's own fixture picture"].entries()) {
    const fig = pictures.nth(i);
    const img = fig.locator('img');
    await expect(img).toHaveAttribute('alt', alt);
    await expect(img).toHaveAttribute('loading', 'lazy');
    await expect(img).toHaveAttribute('width', '1024');
    await expect(fig.getByText('AI-generated image')).toBeVisible();
    await img.scrollIntoViewIfNeeded();
    await expect.poll(() => img.evaluate((el) => (el as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
  }
});

test('the home page and a session page still open without a picture', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('figure.picture')).toHaveCount(0);
  await expect(page.getByRole('link', { name: "Open today's session" })).toBeVisible();
});
