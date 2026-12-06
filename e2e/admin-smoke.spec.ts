import { test, expect } from './fixtures';

const OK_STATUS = 200;
// The Payload admin bundle is large and compiles on first request in dev.
const ADMIN_LOAD_TIMEOUT_MS = 90_000;

test('Payload admin launches', async ({ page }) => {
  test.setTimeout(ADMIN_LOAD_TIMEOUT_MS);
  const response = await page.goto('/admin', {
    timeout: ADMIN_LOAD_TIMEOUT_MS,
  });

  expect(response?.status()).toBe(OK_STATUS);
  await expect(page).toHaveURL(/\/admin\/(?:login|create-first-user)/);
  await expect(page.getByRole('heading')).toBeVisible();
});
