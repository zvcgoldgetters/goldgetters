import { test, expect } from './fixtures';

const OK_STATUS = 200;
const NOT_FOUND_STATUS = 404;

const publicPages = [
  { path: '/', heading: 'ZVC Goldgetters' },
  { path: '/nieuws', heading: 'Nieuws' },
  { path: '/team', heading: 'Team' },
  { path: '/wedstrijden', heading: 'Wedstrijden' },
  { path: '/fotos', heading: "Foto's & Albums." },
  { path: '/statistieken', heading: 'Statistieken' },
] as const;

publicPages.forEach(({ path, heading }) => {
  test(`${path} loads with its heading and shared navigation`, async ({
    page,
  }) => {
    const response = await page.goto(path);

    expect(response?.status()).toBe(OK_STATUS);
    await expect(page).toHaveURL(path);
    await expect(page.locator('html')).toHaveAttribute('lang', 'nl-BE');
    await expect(page.getByRole('main')).toBeVisible();
    await expect(
      page.getByRole('heading', { name: heading, level: 1 }),
    ).toBeVisible();
    if (path === '/fotos') {
      await expect(
        page.getByText(
          'Wedstrijdbeelden, toernooien en clubmomenten door de seizoenen heen.',
        ),
      ).toBeVisible();
    }
    await expect(
      page
        .getByRole('banner')
        .getByRole('link', { name: 'ZVC Goldgetters', exact: true }),
    ).toHaveAttribute('href', '/');
    const attribution = page.getByRole('link', { name: 'Cotersus' });
    await expect(attribution).toHaveAttribute(
      'href',
      'https://www.cotersus.be/',
    );
    await expect(attribution).toHaveAttribute('target', '_blank');
    await expect(attribution).toHaveAttribute('rel', /\bnoopener\b/);
    await expect(attribution).toHaveAttribute('rel', /\bnoreferrer\b/);

    const hasOverflow = await page.evaluate(
      () =>
        document.documentElement.scrollWidth > window.innerWidth + 1 ||
        document.body.scrollWidth > window.innerWidth + 1,
    );
    expect(hasOverflow).toBe(false);
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
      'href',
      /.+/,
    );
    await expect(page.locator('meta[property="og:title"]')).toHaveAttribute(
      'content',
      /.+/,
    );
  });
});

test('robots.txt and sitemap.xml are served with public routes and private disallows', async ({
  request,
}) => {
  const robotsResponse = await request.get('/robots.txt');
  expect(robotsResponse.status()).toBe(OK_STATUS);
  const robotsText = await robotsResponse.text();
  expect(robotsText).toContain('Disallow: /admin');
  expect(robotsText).toContain('Disallow: /api');
  expect(robotsText).toContain('Sitemap:');

  const sitemapResponse = await request.get('/sitemap.xml');
  expect(sitemapResponse.status()).toBe(OK_STATUS);
  const sitemapXml = await sitemapResponse.text();
  expect(sitemapXml).toContain('<urlset');
  expect(sitemapXml).toContain('/nieuws</loc>');
  expect(sitemapXml).toContain('/wedstrijden</loc>');
  expect(sitemapXml).toContain('/nieuws/paginatiebericht-01</loc>');
  expect(sitemapXml).toContain('/nieuws/paginatiebericht-13</loc>');
  expect(
    sitemapXml.match(
      /<loc>https?:\/\/[^<]+\/nieuws\/paginatiebericht-\d{2}<\/loc>/g,
    ),
  ).toHaveLength(13);
  expect(sitemapXml).not.toContain('Paginatiebericht');
  const articleResponse = await request.get('/nieuws/paginatiebericht-01');
  expect(articleResponse.status()).toBe(OK_STATUS);
});

test('unknown routes return 404', async ({ page }) => {
  const response = await page.goto('/does-not-exist');
  expect(response?.status()).toBe(NOT_FOUND_STATUS);
});

test('the selected theme persists across navigation and reload', async ({
  page,
}) => {
  await page.goto('/');
  const html = page.locator('html');
  const wasDark = ((await html.getAttribute('class')) ?? '')
    .split(/\s+/)
    .includes('dark');
  await page.getByRole('button', { name: /toggle theme/i }).click();
  if (wasDark) {
    await expect(html).not.toHaveClass(/\bdark\b/);
  } else {
    await expect(html).toHaveClass(/\bdark\b/);
  }
  await page.goto('/nieuws');
  await page.reload();
  if (wasDark) {
    await expect(html).not.toHaveClass(/\bdark\b/);
  } else {
    await expect(html).toHaveClass(/\bdark\b/);
  }
});
