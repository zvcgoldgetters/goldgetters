import { test, expect } from './fixtures';

const OK_STATUS = 200;

test('/team renders the team roster page cleanly', async ({ page }) => {
  const response = await page.goto('/team');
  expect(response?.status()).toBe(OK_STATUS);
  await expect(page).toHaveURL('/team');
  await expect(
    page.getByRole('heading', { name: 'Team', level: 1 }),
  ).toBeVisible();
  await expect(
    page.getByRole('heading', { name: 'Uitrusting & Logo' }),
  ).toHaveCount(0);
  await expect(page.getByText('KIT', { exact: true })).toHaveCount(0);

  const hasOverflow = await page.evaluate(
    () =>
      document.documentElement.scrollWidth > window.innerWidth + 1 ||
      document.body.scrollWidth > window.innerWidth + 1,
  );
  expect(hasOverflow).toBe(false);
});
