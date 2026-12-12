import { expect, test } from './fixtures';

test('unknown news detail slug renders the not-found page', async ({
  page,
}) => {
  await page.goto('/nieuws/does-not-exist');
  await expect(
    page.getByRole('heading', { level: 1, name: 'Pagina niet gevonden' }),
  ).toBeVisible();
  await expect(
    page.getByRole('link', { name: 'Ga terug naar de homepagina' }),
  ).toBeVisible();
});
