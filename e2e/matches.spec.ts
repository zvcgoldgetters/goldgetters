import { test, expect } from './fixtures';

const OK_STATUS = 200;

test('/wedstrijden renders the matches overview cleanly', async ({ page }) => {
  const response = await page.goto('/wedstrijden');
  expect(response?.status()).toBe(OK_STATUS);
  await expect(page).toHaveURL('/wedstrijden');
  await expect(
    page.getByRole('heading', { name: 'Wedstrijden', level: 1 }),
  ).toBeVisible();

  const hasOverflow = await page.evaluate(
    () =>
      document.documentElement.scrollWidth > window.innerWidth + 1 ||
      document.body.scrollWidth > window.innerWidth + 1,
  );
  expect(hasOverflow).toBe(false);
});

test('upcoming match exposes separate team and Details links in keyboard order', async ({
  page,
}) => {
  await page.goto('/wedstrijden');
  await page.getByRole('tab', { name: /Competitie/ }).click();
  await page.clock.install({ time: new Date('2021-01-01T12:00:00.000Z') });
  await page.getByRole('tab', { name: 'Alle types' }).click();

  const banner = page.getByRole('region', { name: 'Volgende wedstrijd' });
  const homeTeam = banner.locator(
    'a[href="/statistieken/tegenstanders/fixture-short-opponent"]',
  );
  const awayTeam = banner.locator('a[href="/team"]');
  const details = banner.getByRole('link', {
    name: 'Details: Au Contraire - ZVC Goldgetters',
  });

  await expect(homeTeam).toHaveCount(1);
  await expect(awayTeam).toHaveCount(1);
  await expect(details).toHaveAttribute('href', /\/wedstrijden\/\d+/);
  await expect(banner.locator('a a')).toHaveCount(0);

  await homeTeam.focus();
  await expect(homeTeam).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(awayTeam).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(details).toBeFocused();
});
