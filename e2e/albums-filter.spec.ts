import { test, expect } from './fixtures';

const MOBILE_WIDTH = 320;
const SEASON_TAB_COUNT = 3;

test('wrapped season tabs contain both rows and filter albums by keyboard at 320px', async ({
  page,
}) => {
  test.skip(
    (page.viewportSize()?.width ?? 0) !== MOBILE_WIDTH,
    '320px mobile projects',
  );
  await page.goto('/fotos');
  const rail = page.getByRole('tablist', { name: 'Filter albums op seizoen' });
  const tabs = rail.getByRole('tab');
  await expect(tabs).toHaveCount(SEASON_TAB_COUNT);
  const count = page.getByText('2 albums getoond', { exact: true });
  await expect(count).toBeVisible();

  const bounds = await rail.evaluate((element) => {
    const tabRects = [...element.querySelectorAll('[role="tab"]')].map((tab) =>
      tab.getBoundingClientRect(),
    );
    return {
      railBottom: element.getBoundingClientRect().bottom,
      tabBottom: Math.max(...tabRects.map((rect) => rect.bottom)),
      rows: new Set(tabRects.map((rect) => rect.top)).size,
    };
  });
  expect(bounds.rows).toBeGreaterThan(1);
  expect(bounds.railBottom).toBeGreaterThanOrEqual(bounds.tabBottom);
  expect((await count.boundingBox())?.y).toBeGreaterThanOrEqual(
    bounds.railBottom,
  );

  await tabs.first().press('ArrowRight');
  await expect(
    rail.getByRole('tab', { name: '2025-2026 (1)' }),
  ).toHaveAttribute('aria-selected', 'true');
  await expect(
    page.getByText('1 album getoond', { exact: true }),
  ).toBeVisible();
  await expect(page.getByText('Winteralbum', { exact: true })).toHaveCount(0);
  await expect(
    page.getByText('Herfstalbum', { exact: true }).first(),
  ).toBeVisible();
});
