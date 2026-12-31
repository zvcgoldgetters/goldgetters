import { expect, test } from '@playwright/test';

test('public news pagination and RSS discovery are available', async ({
  page,
}) => {
  await page.goto('/nieuws');

  await expect(
    page.getByRole('heading', { level: 1, name: 'Nieuws' }),
  ).toBeVisible();
  await expect(page.getByText('Paginatiebericht 01')).toBeVisible();
  await expect(page.getByText('Pagina 1 van 2')).toBeVisible();
  await expect(
    page.getByRole('link', { name: 'Volgende pagina met nieuwsberichten' }),
  ).toHaveAttribute('href', '/nieuws/pagina/2');
  const rssLink = page.getByRole('link', { name: 'RSS-feed' });
  await expect(rssLink).toHaveAttribute('href', '/rss.xml');
  const footerRss = page.locator('footer').getByRole('link', { name: 'RSS' });
  await expect(footerRss).toHaveAttribute('href', '/rss.xml');
  const rssAlternate = page.locator(
    'link[rel="alternate"][type="application/rss+xml"]',
  );
  await expect(rssAlternate).toHaveAttribute(
    'title',
    'ZVC Goldgetters – Nieuws',
  );
  await expect(rssAlternate).toHaveAttribute('href', /\/rss\.xml$/);

  await page.goto('/nieuws/pagina/2');
  await expect(page).toHaveURL('/nieuws/pagina/2');
  await expect(page.getByText('Pagina 2 van 2')).toBeVisible();
  await expect(page.getByText('Paginatiebericht 13')).toBeVisible();
  await expect(
    page.getByRole('link', { name: 'Vorige pagina met nieuwsberichten' }),
  ).toHaveAttribute('href', '/nieuws');

  await page.goto('/');
  await expect(
    page.locator('link[rel="alternate"][type="application/rss+xml"]'),
  ).toHaveAttribute('href', /\/rss\.xml$/);
});
