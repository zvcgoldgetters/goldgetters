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
  const count = page.getByText('24 albums getoond', { exact: true });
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

  const panel = page.getByRole('tabpanel');
  await expect(panel).toBeVisible();

  const initialAria = await page.evaluate(() => {
    const tabElements = [...document.querySelectorAll('[role="tab"]')];
    const panels = [...document.querySelectorAll('[role="tabpanel"]')];
    const active = tabElements.find(
      (el) => el.getAttribute('aria-selected') === 'true',
    );
    return {
      panelCount: panels.length,
      allControlsValid: tabElements.every((el) => {
        const controlsId = el.getAttribute('aria-controls');
        if (!controlsId) {
          return false;
        }
        const matches = document.querySelectorAll(`#${CSS.escape(controlsId)}`);
        return (
          matches.length === 1 && matches[0].getAttribute('role') === 'tabpanel'
        );
      }),
      panelLabelMatchesActive:
        Boolean(active?.id) &&
        panels[0]?.getAttribute('aria-labelledby') === active?.id,
    };
  });
  expect(initialAria).toEqual({
    panelCount: 1,
    allControlsValid: true,
    panelLabelMatchesActive: true,
  });

  await tabs.first().press('ArrowRight');
  const nextTab = rail.getByRole('tab', { name: '2025-2026 (1)' });
  await expect(nextTab).toHaveAttribute('aria-selected', 'true');
  const nextTabId = await nextTab.getAttribute('id');
  expect(nextTabId).toBeTruthy();
  await expect(panel).toHaveAttribute('aria-labelledby', nextTabId ?? '');
  await expect(
    page.getByText('1 album getoond', { exact: true }),
  ).toBeVisible();
  await expect(page.getByText('Winteralbum', { exact: true })).toHaveCount(0);
  await expect(
    page.getByText('Herfstalbum', { exact: true }).first(),
  ).toBeVisible();
});
