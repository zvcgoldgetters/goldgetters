import { test, expect } from './fixtures';

const OK_STATUS = 200;

test('/statistieken renders the statistics page cleanly', async ({ page }) => {
  const response = await page.goto('/statistieken');
  expect(response?.status()).toBe(OK_STATUS);
  await expect(page).toHaveURL('/statistieken');
  await expect(
    page.getByRole('heading', { name: 'Statistieken', level: 1 }),
  ).toBeVisible();

  const hasOverflow = await page.evaluate(
    () =>
      document.documentElement.scrollWidth > window.innerWidth + 1 ||
      document.body.scrollWidth > window.innerWidth + 1,
  );
  expect(hasOverflow).toBe(false);
});

test('/statistieken/tegenstanders redirects to /statistieken#tegenstanders', async ({
  page,
}) => {
  const response = await page.goto('/statistieken/tegenstanders');
  expect(response?.status()).toBe(OK_STATUS);
  await expect(page).toHaveURL('/statistieken#tegenstanders');
  await expect(
    page.getByRole('heading', { name: 'Statistieken', level: 1 }),
  ).toBeVisible();

  const hasOverflow = await page.evaluate(
    () =>
      document.documentElement.scrollWidth > window.innerWidth + 1 ||
      document.body.scrollWidth > window.innerWidth + 1,
  );
  expect(hasOverflow).toBe(false);
});

test('/nieuwsarchief redirects to the current news listing', async ({
  page,
}) => {
  await page.goto('/nieuwsarchief');
  await expect(page).toHaveURL('/nieuws');
  await expect(
    page.getByRole('heading', { name: 'Nieuws', level: 1 }),
  ).toBeVisible();
});
