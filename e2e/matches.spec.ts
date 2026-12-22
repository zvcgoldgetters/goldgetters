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
