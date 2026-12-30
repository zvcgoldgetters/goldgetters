import { expect, test } from './fixtures';

const VIEWPORT_WIDTHS = [320, 375, 390, 768, 1280] as const;
const VIEWPORT_HEIGHT = 800;
const STREAMED_SOFT_404_STATUS = 200;

test.describe('Player detail page (/team/[id])', () => {
  test('links from /team to /team/[id] without private fields or horizontal overflow', async ({
    page,
  }) => {
    await page.goto('/team');

    const firstPlayerLink = page.locator('a[href^="/team/"]').first();
    const hasPlayerLink = (await firstPlayerLink.count()) > 0;
    test.skip(!hasPlayerLink, 'No seeded players on /team in this environment');

    const href = await firstPlayerLink.getAttribute('href');
    expect(href).toMatch(/^\/team\/\d+$/);

    await firstPlayerLink.click();
    await page.waitForURL(new RegExp(`^.*${href}$`));

    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(
      page.getByRole('link', { name: /Terug naar team/i }),
    ).toHaveAttribute('href', '/team');

    const bodyText = await page.locator('body').innerText();
    expect(bodyText).not.toMatch(/licenseStatus|Licentie|Leeftijd/i);

    await VIEWPORT_WIDTHS.reduce<Promise<void>>(async (previous, width) => {
      await previous;
      await page.setViewportSize({ width, height: VIEWPORT_HEIGHT });
      const overflow = await page.evaluate(
        () =>
          document.documentElement.scrollWidth >
          document.documentElement.clientWidth,
      );
      expect(overflow, `Horizontal overflow at ${width}px`).toBe(false);
    }, Promise.resolve());
  });

  test('renders noindex not-found UI for invalid player ID (streamed soft 404)', async ({
    page,
  }) => {
    const response = await page.goto('/team/not-a-valid-id');
    expect(response?.status()).toBe(STREAMED_SOFT_404_STATUS);
    await expect(
      page.locator('meta[name="robots"][content*="nofollow"]'),
    ).toHaveAttribute('content', /noindex.*nofollow/);
    await expect(page.locator('link[rel="canonical"]')).toHaveCount(0);
    await expect(
      page.getByRole('heading', { level: 1, name: 'Pagina niet gevonden' }),
    ).toBeVisible();
    await expect(
      page.getByRole('link', { name: 'Ga terug naar de homepagina' }),
    ).toBeVisible();
  });
});
