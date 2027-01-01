import { expect, test } from '@playwright/test';
import { opponentFixtureSlug } from './statistics-fixture';

[320, 1280].forEach((width) => {
  ['/nieuws', '/fotos'].forEach((route) => {
    test(`cards share spacing on ${route} at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(route);

      const content = page.locator('[data-slot="card-content"]').first();
      await expect(content).toBeVisible();
      const spacing = await content.evaluate((element) => {
        const style = getComputedStyle(element);
        return [style.paddingLeft, style.paddingRight, style.paddingBottom];
      });
      const padding = width < 640 ? '20px' : '24px';
      expect(spacing).toEqual([padding, padding, padding]);
    });
  });

  test(`card headers share body spacing at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/contact');
    const card = page
      .locator('[data-slot="card"]')
      .filter({
        has: page.locator('[data-slot="card-header"]'),
      })
      .first();
    await expect(card).toBeVisible();
    const topPadding = await card
      .locator('[data-slot="card-content"]')
      .first()
      .evaluate((element) => getComputedStyle(element).paddingTop);
    expect(topPadding).toBe('0px');
  });
});

[320, 1440].forEach((width) => {
  test(`team statistics fit inside their card at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(`/statistieken/tegenstanders/${opponentFixtureSlug}`);

    const card = page.locator('[data-slot="card"]').filter({
      has: page.getByRole('heading', { name: 'Ploegstatistieken' }),
    });
    await expect(card).toBeVisible();
    const lastRow = card.getByText('Doelpuntensaldo', { exact: true });
    await expect(lastRow).toBeVisible();
    const [cardBounds, rowBounds] = await Promise.all([
      card.boundingBox(),
      lastRow.boundingBox(),
    ]);
    expect(cardBounds).not.toBeNull();
    expect(rowBounds).not.toBeNull();
    if (!cardBounds || !rowBounds) {
      throw new Error('Card and final row must have visible bounds');
    }
    expect(rowBounds.y + rowBounds.height).toBeLessThanOrEqual(
      cardBounds.y + cardBounds.height,
    );
    const overflow = await card.evaluate((element) => ({
      content: element.scrollHeight,
      visible: element.clientHeight,
    }));
    expect(overflow.content).toBeLessThanOrEqual(overflow.visible + 1);
  });
});
