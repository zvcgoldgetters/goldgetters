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
  await expect(page.getByRole('heading', { name: 'Welkom' })).toBeVisible();

  await page.locator('input[type=email]').fill('first-admin@example.test');
  const passwords = page.locator('input[type=password]');
  await expect(passwords).toHaveCount(2);
  await passwords.nth(0).fill('TestPassword123!');
  await passwords.nth(1).fill('TestPassword123!');

  await page.getByRole('button', { name: 'Aanmaken' }).click();
  await expect(page).toHaveURL(/\/admin(\/)?$/, {
    timeout: ADMIN_LOAD_TIMEOUT_MS,
  });
  await expect(page.getByRole('link', { name: 'Uitloggen' })).toBeVisible();
  await Promise.all(
    [
      'Gebruikers',
      'Spelers',
      'Ploegen',
      'Locaties',
      'Competities',
      'Seizoenen',
      'Wedstrijden',
      'Ploegactiviteiten',
      'Wedstrijdverslagen',
      'Voorbeschouwingen',
      'Nieuwsberichten',
      'Fotoalbums',
      'Mediabestanden',
      'Boekingen',
      'Bronrecords',
      'Importreeksen',
    ].map((collectionLabel) =>
      expect(
        page.getByRole('link', { name: collectionLabel, exact: true }),
      ).toBeVisible(),
    ),
  );
  await expect(
    page.getByRole('link', { name: 'Clubinstellingen', exact: true }),
  ).toBeVisible();

  await page.goto('/admin/collections/matches');
  await expect(
    page.getByRole('heading', { name: 'Wedstrijden' }),
  ).toBeVisible();
  await page.goto('/admin/collections/matches/create');
  await expect(page.getByText('Thuisploeg', { exact: true })).toBeVisible();
  await expect(page.getByText('Bezoekersploeg', { exact: true })).toBeVisible();
  await expect(page.getByText(/^Datum/)).toBeVisible();
  await page.getByRole('button', { name: 'Bewaar' }).click();
  await expect(page.getByText('Dit veld is verplicht.').first()).toBeVisible();

  await page.goto('/admin/globals/club-settings');
  await expect(page.getByText(/^Clubnaam/)).toBeVisible();
  await expect(page.getByText('Huidig seizoen', { exact: true })).toBeVisible();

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
