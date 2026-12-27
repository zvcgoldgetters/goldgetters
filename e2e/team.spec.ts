import { test, expect } from './fixtures';

const OK_STATUS = 200;
const MOBILE_BREAKPOINT = 640;
const RESERVE_TAB_COUNT = 3;
const INITIAL_RESERVE_COUNT = 3;
const TENURE_CELL_INDEX = 2;
const OVERLAP_TOLERANCE_PX = 0.5;

test('/team renders the team roster page cleanly', async ({ page }) => {
  const response = await page.goto('/team');
  expect(response?.status()).toBe(OK_STATUS);
  await expect(page).toHaveURL('/team');
  await expect(
    page.getByRole('heading', { name: 'Team', level: 1 }),
  ).toBeVisible();
  await expect(
    page.getByRole('heading', { name: 'Uitrusting & Logo' }),
  ).toHaveCount(0);
  await expect(page.getByText('KIT', { exact: true })).toHaveCount(0);

  const hasOverflow = await page.evaluate(
    () =>
      document.documentElement.scrollWidth > window.innerWidth + 1 ||
      document.body.scrollWidth > window.innerWidth + 1,
  );
  expect(hasOverflow).toBe(false);
});

test('/team reserve table avoids overlap and wires filter tabs to a live tabpanel', async ({
  page,
}) => {
  await page.goto('/team');
  const reserveRegion = page.getByRole('region', {
    name: 'Aanvullende selectie',
  });
  await expect(reserveRegion).toBeVisible();

  const rail = reserveRegion.getByRole('tablist', {
    name: 'Filter aanvullende selectie op positie',
  });
  const tabs = rail.getByRole('tab');
  await expect(tabs).toHaveCount(RESERVE_TAB_COUNT);
  const panel = reserveRegion.getByRole('tabpanel');
  await expect(panel).toBeVisible();

  const checkAria = async (expectedTabName: string) => {
    const activeTab = rail.getByRole('tab', { name: expectedTabName });
    await expect(activeTab).toHaveAttribute('aria-selected', 'true');
    const ariaCheck = await reserveRegion.evaluate((region) => {
      const tabElements = [...region.querySelectorAll('[role="tab"]')];
      const panels = [...region.querySelectorAll('[role="tabpanel"]')];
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
          const matches = document.querySelectorAll(
            `#${CSS.escape(controlsId)}`,
          );
          return (
            matches.length === 1 &&
            matches[0].getAttribute('role') === 'tabpanel'
          );
        }),
        panelLabelMatchesActive:
          Boolean(active?.id) &&
          panels[0]?.getAttribute('aria-labelledby') === active?.id,
      };
    });
    expect(ariaCheck).toEqual({
      panelCount: 1,
      allControlsValid: true,
      panelLabelMatchesActive: true,
    });
  };

  await checkAria('Alle');
  await expect(panel.getByText('Synthetic Keeper')).toBeVisible();
  await expect(
    panel.getByText('Synthetic Very Long Outfield Player'),
  ).toBeVisible();

  const viewportWidth = page.viewportSize()?.width ?? 0;
  const layout = await panel.evaluate(
    (panelEl, { isMobile, tenureIndex, tolerance }) => {
      const rectsOverlap = (first: DOMRect, second: DOMRect) =>
        first.left < second.right - tolerance &&
        first.right > second.left + tolerance &&
        first.top < second.bottom - tolerance &&
        first.bottom > second.top + tolerance;

      const checkRow = (row: Element): string[] => {
        const cells = [...row.querySelectorAll('td')];
        const nameText = cells[0].querySelector('p');
        const labelEl = isMobile
          ? cells[0].querySelector('span.sm\\:hidden')
          : cells[1].querySelector('p');
        const nameRect = nameText?.getBoundingClientRect();
        const labelRect = labelEl?.getBoundingClientRect();
        const tenureRect = cells[tenureIndex].getBoundingClientRect();
        const rowName = nameText?.textContent ?? 'unknown';
        const checks: [boolean, string][] = [
          [
            Boolean(nameRect && labelRect && rectsOverlap(nameRect, labelRect)),
            `name/position overlap: ${rowName}`,
          ],
          [
            Boolean(nameRect && rectsOverlap(nameRect, tenureRect)),
            `name/tenure overlap: ${rowName}`,
          ],
          [
            Boolean(labelRect && rectsOverlap(labelRect, tenureRect)),
            `position/tenure overlap: ${rowName}`,
          ],
        ];
        return checks
          .filter(([hasOverlap]) => hasOverlap)
          .map(([, message]) => message);
      };

      const tableContainer = panelEl.querySelector(
        '[data-slot="table-container"]',
      );
      const tableOverflow = tableContainer
        ? tableContainer.scrollWidth > tableContainer.clientWidth + 1
        : false;
      const rows = [...panelEl.querySelectorAll('tbody tr')];
      return {
        pageOverflow:
          document.documentElement.scrollWidth > window.innerWidth + 1 ||
          document.body.scrollWidth > window.innerWidth + 1,
        tableOverflow,
        issues: rows.flatMap(checkRow),
        rowCount: rows.length,
      };
    },
    {
      isMobile: viewportWidth < MOBILE_BREAKPOINT,
      tenureIndex: TENURE_CELL_INDEX,
      tolerance: OVERLAP_TOLERANCE_PX,
    },
  );

  expect(layout.rowCount).toBe(INITIAL_RESERVE_COUNT);
  expect(layout.pageOverflow).toBe(false);
  expect(layout.tableOverflow).toBe(false);
  expect(layout.issues).toEqual([]);

  const countBadge = reserveRegion
    .locator('[data-slot="badge"]')
    .filter({ hasText: /^\d+$/ });
  await expect(countBadge).toHaveText('3');

  const allTab = rail.getByRole('tab', { name: 'Alle' });
  await allTab.focus();
  await allTab.press('ArrowRight');
  await checkAria('Veldspeler');
  await expect(countBadge).toHaveText('2');
  await expect(panel.getByText('Synthetic Keeper')).toHaveCount(0);
  await expect(panel.getByText('Synthetic Outfield')).toBeVisible();

  await rail.getByRole('tab', { name: 'Veldspeler' }).press('ArrowRight');
  await checkAria('Doelman');
  await expect(countBadge).toHaveText('1');
  await expect(panel.getByText('Synthetic Keeper')).toBeVisible();
  await expect(panel.getByText('Synthetic Outfield')).toHaveCount(0);

  await rail.getByRole('tab', { name: 'Doelman' }).press('ArrowLeft');
  await checkAria('Veldspeler');
  await expect(countBadge).toHaveText('2');
});
