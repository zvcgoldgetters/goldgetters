import { test, expect } from './fixtures';

const OK_STATUS = 200;

test('/ploeg renders the team roster page cleanly', async ({ page }) => {
  const response = await page.goto('/ploeg');
  expect(response?.status()).toBe(OK_STATUS);
  await expect(page).toHaveURL('/ploeg');
  await expect(
    page.getByRole('heading', { name: 'Ploeg', level: 1 }),
  ).toBeVisible();
  await expect(page.getByText('Selectie')).toBeVisible();

  const hasOverflow = await page.evaluate(
    () =>
      document.documentElement.scrollWidth > window.innerWidth + 1 ||
      document.body.scrollWidth > window.innerWidth + 1,
  );
  expect(hasOverflow).toBe(false);
});
