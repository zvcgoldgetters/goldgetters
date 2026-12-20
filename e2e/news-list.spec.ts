import { expect, test } from '@playwright/test';

test('public news page renders an empty state without published articles', async ({
  page,
}) => {
  await page.goto('/nieuws');

  await expect(
    page.getByRole('heading', { level: 1, name: 'Nieuws' }),
  ).toBeVisible();
  await expect(
    page.getByText('Er zijn momenteel geen nieuwsberichten gepubliceerd.'),
  ).toBeVisible();
  await expect(page.locator('main a')).toHaveCount(0);
});
