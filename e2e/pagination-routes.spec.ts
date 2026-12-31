import { expect, test } from './fixtures';

const OK_STATUS = 200;
const PERMANENT_REDIRECT = 308;
const FIRST_PAGE_REDIRECTS = [
  ['/nieuws/pagina/1', '/nieuws'],
  ['/fotos/pagina/1', '/fotos'],
] as const;

FIRST_PAGE_REDIRECTS.forEach(([source, destination]) => {
  test(`${source} permanently redirects to the canonical listing`, async ({
    request,
  }) => {
    const response = await request.get(source, { maxRedirects: 0 });
    expect(response.status()).toBe(PERMANENT_REDIRECT);
    expect(response.headers().location).toBe(destination);
    expect((await request.get(destination)).status()).toBe(OK_STATUS);
  });
});

const INVALID_PAGINATION_ROUTES = [
  '/nieuws/pagina/0',
  '/nieuws/pagina/not-a-number',
  '/nieuws/pagina/99',
  '/fotos/pagina/0',
  '/fotos/pagina/not-a-number',
  '/fotos/pagina/99',
] as const;

INVALID_PAGINATION_ROUTES.forEach((route) => {
  test(`${route} renders the not-found page`, async ({ page }) => {
    await page.goto(route);
    await expect(page).toHaveURL(route);
    await expect(
      page.getByRole('heading', { name: 'Pagina niet gevonden' }),
    ).toBeVisible();
  });
});

test('the second album page has a working return path and only one page of records', async ({
  page,
}) => {
  await page.goto('/fotos');
  await expect(page.getByText('Pagina 1 van 2')).toBeVisible();
  await expect(
    page.getByRole('link', { name: 'Volgende', exact: true }),
  ).toHaveAttribute('href', '/fotos/pagina/2');

  await page.goto('/fotos/pagina/2');
  await expect(page).toHaveURL('/fotos/pagina/2');
  await expect(page.getByText('Pagina 2 van 2')).toBeVisible();
  await expect(
    page.getByRole('heading', { name: "Foto's & Albums." }),
  ).toBeVisible();
  await expect(page.getByText('Clubarchief · 25 albums')).toBeVisible();
  await expect(
    page.getByRole('link', { name: 'Vorige', exact: true }),
  ).toHaveAttribute('href', '/fotos');
  await expect(
    page.getByRole('link', { name: 'Volgende', exact: true }),
  ).toHaveCount(0);
});
