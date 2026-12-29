import { test, expect } from './fixtures';
import type { Page } from '@playwright/test';
import { HomePage } from './pages/home-page';

async function expectNoHorizontalOverflow(page: Page) {
  const widths = await page.evaluate(() => ({
    innerWidth: window.innerWidth,
    docScrollWidth: document.documentElement.scrollWidth,
    bodyScrollWidth: document.body.scrollWidth,
  }));

  expect(widths.docScrollWidth).toBeLessThanOrEqual(widths.innerWidth + 1);
  expect(widths.bodyScrollWidth).toBeLessThanOrEqual(widths.innerWidth + 1);
}

test('has title', async ({ page }) => {
  const homePage = new HomePage(page);
  await homePage.goto();
  await expect(homePage.mainHeading).toBeVisible();
  await homePage.openNavMenuIfCollapsed();
  await expect(homePage.contactNavLink).toBeVisible();
  await expectNoHorizontalOverflow(page);

  await expect(page).toHaveTitle(/Goldgetters|ZVC/);
});

test('renders the landing hero and footer RSS link together', async ({
  page,
}) => {
  const homePage = new HomePage(page);
  await homePage.goto();
  await expect(homePage.heroPrimaryCtaLink).toHaveAttribute(
    'href',
    '/wedstrijden',
  );

  const footer = page.getByRole('contentinfo');
  await expect(
    footer.getByRole('link', { name: 'RSS', exact: true }),
  ).toHaveAttribute('href', '/rss.xml');
  await expect(
    footer
      .getByRole('navigation', { name: 'Contact' })
      .getByRole('link', { name: 'RSS', exact: true }),
  ).toHaveCount(0);
});
