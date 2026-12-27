import { expect, test } from './fixtures';

// The Payload admin bundle compiles on first request in dev.
const ADMIN_LOAD_TIMEOUT_MS = 120_000;

test('public first-user setup is unavailable', async ({ page, request }) => {
  test.setTimeout(ADMIN_LOAD_TIMEOUT_MS);
  const customSetup = await request.post('/api/auth/bootstrap-first-user', {
    data: { email: 'untrusted@example.test' },
  });
  expect(customSetup.status()).toBe(403);
  const payloadSetup = await request.post('/api/users/first-register', {
    data: { email: 'untrusted@example.test', password: 'unused' },
  });
  expect(payloadSetup.status()).toBe(403);
  const refresh = await request.post('/api/users/refresh-token');
  expect(refresh.status()).toBe(403);

  await page.goto('/admin/create-first-user', {
    timeout: ADMIN_LOAD_TIMEOUT_MS,
  });
  await expect(page).toHaveURL(/\/admin\/login/, {
    timeout: ADMIN_LOAD_TIMEOUT_MS,
  });
  await expect(page.locator('input[type=password]')).toHaveCount(0);
  await expect(page.getByRole('button', { name: /create/i })).toHaveCount(0);
});
