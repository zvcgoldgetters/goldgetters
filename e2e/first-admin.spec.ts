import { expect, test } from './fixtures';

// The Payload admin bundle compiles on first request in dev.
const ADMIN_LOAD_TIMEOUT_MS = 120_000;

test('first registration creates an administrator without choosing a role', async ({
  page,
}) => {
  test.setTimeout(ADMIN_LOAD_TIMEOUT_MS);
  await page.goto('/admin/create-first-user', {
    timeout: ADMIN_LOAD_TIMEOUT_MS,
  });

  await page.locator('input[type=email]').fill('first-admin@example.test');
  const passwords = page.locator('input[type=password]');
  await expect(passwords).toHaveCount(2);
  await passwords.nth(0).fill('TestPassword123!');
  await passwords.nth(1).fill('TestPassword123!');

  await page.getByRole('button', { name: /create/i }).click();
  await expect(page).toHaveURL(/\/admin(\/)?$/, {
    timeout: ADMIN_LOAD_TIMEOUT_MS,
  });
  await expect(page.getByRole('link', { name: 'Log out' })).toBeVisible();

  const result = await page.evaluate(async () => {
    const response = await fetch('/api/users/me');
    const body = (await response.json()) as {
      user: { email: string; roles: string[] } | null;
    };
    return { body, ok: response.ok };
  });
  expect(result.ok).toBe(true);
  expect(result.body.user?.email).toBe('first-admin@example.test');
  expect(result.body.user?.roles).toEqual(['administrator']);
});
