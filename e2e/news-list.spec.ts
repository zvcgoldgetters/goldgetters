import { expect, test } from '@playwright/test';

test('public news page renders an empty state without published articles and exposes RSS discovery', async ({
  page,
}) => {
  await page.goto('/nieuws');

  await expect(
    page.getByRole('heading', { level: 1, name: 'Nieuws' }),
  ).toBeVisible();
  await expect(
    page.getByText('Er zijn momenteel geen nieuwsberichten gepubliceerd.'),
  ).toBeVisible();
  const mainLinks = page.locator('main a');
  await expect(mainLinks).toHaveCount(1);
  await expect(mainLinks.first()).toHaveAccessibleName('RSS-feed');
  await expect(mainLinks.first()).toHaveAttribute('href', '/rss.xml');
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

  await page.goto('/');
  await expect(
    page.locator('link[rel="alternate"][type="application/rss+xml"]'),
  ).toHaveAttribute('href', /\/rss\.xml$/);
});
