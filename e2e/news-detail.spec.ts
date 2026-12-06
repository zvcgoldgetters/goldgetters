import { expect, test } from './fixtures';

const NOT_FOUND_STATUS = 404;

test('unknown news detail slug returns 404', async ({ page }) => {
  const response = await page.goto('/nieuws/does-not-exist');
  expect(response?.status()).toBe(NOT_FOUND_STATUS);
});
