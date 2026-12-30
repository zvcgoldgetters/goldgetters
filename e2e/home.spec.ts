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

const MOBILE_SMALL_WIDTH = 320;
const MOBILE_STANDARD_WIDTH = 375;
const MOBILE_LARGE_WIDTH = 390;
const TABLET_WIDTH = 768;
const DESKTOP_WIDTH = 1280;
const SOCIAL_RESPONSIVE_WIDTHS = [
  MOBILE_SMALL_WIDTH,
  MOBILE_STANDARD_WIDTH,
  MOBILE_LARGE_WIDTH,
  TABLET_WIDTH,
  DESKTOP_WIDTH,
] as const;
const MIN_TOUCH_TARGET_PX = 44;

test('renders official footer social links accessibly across responsive widths', async ({
  page,
}) => {
  const homePage = new HomePage(page);
  await homePage.goto();

  const footer = page.getByRole('contentinfo');
  const socialList = footer.getByRole('list', { name: 'Volg ZVC Goldgetters' });
  await expect(socialList).toBeVisible();

  const expectedLinks = [
    {
      name: 'ZVC Goldgetters op Facebook (opent in nieuw tabblad)',
      href: 'https://www.facebook.com/Goldgetters/',
    },
    {
      name: 'ZVC Goldgetters op X (opent in nieuw tabblad)',
      href: 'https://x.com/ZVCGoldgetters',
    },
    {
      name: 'ZVC Goldgetters op GitHub (opent in nieuw tabblad)',
      href: 'https://github.com/zvcgoldgetters/goldgetters',
    },
  ];

  await Promise.all(
    expectedLinks.map(async ({ name, href }) => {
      const link = socialList.getByRole('link', { name });
      await expect(link).toHaveAttribute('href', href);
      await expect(link).toHaveAttribute('target', '_blank');
      await expect(link).toHaveAttribute('rel', 'noopener noreferrer');
      await expect(link.locator('svg')).toHaveAttribute('aria-hidden', 'true');
    }),
  );

  await SOCIAL_RESPONSIVE_WIDTHS.reduce<Promise<void>>(
    (previous, width) =>
      previous.then(async () => {
        await page.setViewportSize({ width, height: 900 });
        await expectNoHorizontalOverflow(page);

        await Promise.all(
          expectedLinks.map(async ({ name }) => {
            const box = await socialList
              .getByRole('link', { name })
              .boundingBox();
            expect(box).not.toBeNull();
            expect(box?.width ?? 0).toBeGreaterThanOrEqual(MIN_TOUCH_TARGET_PX);
            expect(box?.height ?? 0).toBeGreaterThanOrEqual(
              MIN_TOUCH_TARGET_PX,
            );
          }),
        );
      }),
    Promise.resolve(),
  );
});
