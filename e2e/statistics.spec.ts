import { test, expect } from './fixtures';
import type { Page, TestInfo } from '@playwright/test';
import {
  opponentFixtureName,
  opponentFixtureSlug,
  seasonFixtureName,
  shortOpponentFixtureName,
} from './statistics-fixture';

const OK_STATUS = 200;
const HOME_AND_AWAY_MATCH_COUNT = 2;
const NARROW_VIEWPORT_WIDTH = 320;
const PHONE_VIEWPORT_WIDTH = 360;
const DESKTOP_VIEWPORT_WIDTH = 1440;
const SM_BREAKPOINT_WIDTH = 640;
const VIEWPORT_HEIGHT = 900;
const OPPONENTS_ANCHOR = '/statistieken/all#tegenstanders';
const MAX_STICKY_WIDTH_RATIO = 0.5;
const PIXEL_TOLERANCE = 1;
const COLD_ROUTE_TIMEOUT_MS = 60_000;

test('/statistieken renders the statistics page cleanly', async ({ page }) => {
  const response = await page.goto('/statistieken');
  expect(response?.status()).toBe(OK_STATUS);
  await expect(page).toHaveURL('/statistieken');
  await expect(
    page.getByRole('heading', { name: 'Statistieken', level: 1 }),
  ).toBeVisible();

  await expect(page.getByRole('combobox', { name: 'Kies seizoen' })).toHaveText(
    `Seizoen ${seasonFixtureName}`,
  );
  await expect(page.locator('#tegenstanders')).toHaveCount(0);

  const hasOverflow = await page.evaluate(
    () =>
      document.documentElement.scrollWidth > window.innerWidth + 1 ||
      document.body.scrollWidth > window.innerWidth + 1,
  );
  expect(hasOverflow).toBe(false);
});

const allSeasonsPath = '/statistieken/all';
const seasonPath = /\/statistieken\/1(?:\?|$)/;
const seasonOptionLabel = `Seizoen ${seasonFixtureName}`;
const loadingText = `${seasonFixtureName} laden…`;
const settledSeasonText = `Statistieken voor ${seasonFixtureName}`;
const navigationTestTimeoutMs = 60_000;
const lateResponseObservationMs = 300;

test.describe('while a season switch is pending', () => {
  test.describe.configure({ timeout: navigationTestTimeoutMs });
  const actions = ['typeahead', 'pointer', 'Enter', 'Space'] as const;
  actions.forEach((action) => {
    test(`handles ${action} on the applied season`, async ({ page }) => {
      const delayedResponse = Promise.withResolvers<undefined>();
      await page.route(seasonPath, async (route) => {
        const response = await route.fetch();
        await delayedResponse.promise;
        await route.fulfill({ response });
      });

      try {
        await page.goto(allSeasonsPath);
        const picker = page.locator('[aria-label="Kies seizoen"]');
        const listbox = page.getByRole('listbox');
        const status = page.locator('[role="status"][aria-live="polite"]');
        await expect(picker).toHaveText('Alle seizoenen');

        await picker.click();
        await listbox.getByRole('option', { name: seasonOptionLabel }).click();
        await expect(status).toHaveText(loadingText);
        await expect(picker).toHaveAttribute('aria-busy', 'true');
        await expect(page).toHaveURL(allSeasonsPath);

        await picker.click();
        const applied = listbox.getByRole('option', { name: 'Alle seizoenen' });
        await expect(applied).toBeFocused();
        if (action === 'typeahead') {
          await page.keyboard.press('a');
          await page.keyboard.press('Space');
          await expect(listbox).toBeVisible();
          await expect(status).toHaveText(loadingText);

          delayedResponse.resolve(undefined);
          await expect(page).toHaveURL(seasonPath);
          await expect(picker).toHaveText(seasonOptionLabel);
          await expect(status).toHaveText(settledSeasonText);
          return;
        }

        if (action === 'pointer') {
          await applied.click();
        } else {
          await page.keyboard.press(action);
        }
        await expect(listbox).toBeHidden();
        await expect(status).toHaveText('Statistieken voor alle seizoenen');
        const lateResponse = page.waitForResponse(
          (response) => seasonPath.test(response.url()) && response.ok(),
        );
        delayedResponse.resolve(undefined);
        expect(await (await lateResponse).finished()).toBeNull();
        // Let the client process the late response before checking that it stayed on A.
        await page.evaluate(
          (delay) => new Promise<void>((resolve) => setTimeout(resolve, delay)),
          lateResponseObservationMs,
        );
        await expect(page).toHaveURL(allSeasonsPath);
        await expect(picker).toHaveText('Alle seizoenen');
        await expect(status).toHaveText('Statistieken voor alle seizoenen');
      } finally {
        delayedResponse.resolve(undefined);
      }
    });
  });
});

test('the legacy opponents URL and back link reach the all-seasons section', async ({
  page,
}) => {
  test.setTimeout(COLD_ROUTE_TIMEOUT_MS);

  const expectOpponentsSection = async () => {
    await page.waitForURL(OPPONENTS_ANCHOR);
    await expect(
      page.locator('#tegenstanders').getByRole('heading', {
        name: 'Tegenstanders',
        level: 2,
      }),
    ).toBeVisible();
    await expect(
      page.getByRole('combobox', { name: 'Kies seizoen' }),
    ).toHaveText('Alle seizoenen');
  };

  const response = await page.goto('/statistieken/tegenstanders');
  expect(response?.status()).toBe(OK_STATUS);
  await expectOpponentsSection();

  await page.getByRole('link', { name: opponentFixtureName }).click();
  await page.waitForURL(`/statistieken/tegenstanders/${opponentFixtureSlug}`);
  await page.getByRole('link', { name: 'Terug naar tegenstanders' }).click();
  await expectOpponentsSection();
});

test('/nieuwsarchief redirects to the current news listing', async ({
  page,
}) => {
  await page.goto('/nieuwsarchief');
  await expect(page).toHaveURL('/nieuws');
  await expect(
    page.getByRole('heading', { name: 'Nieuws', level: 1 }),
  ).toBeVisible();
});

test('opens the roster and match from a populated opponent', async ({
  page,
  isMobile,
}) => {
  test.setTimeout(COLD_ROUTE_TIMEOUT_MS);
  const opponentPath = `/statistieken/tegenstanders/${opponentFixtureSlug}`;
  await page.goto(opponentPath);
  const heading = page.getByRole('heading', {
    name: opponentFixtureName,
    level: 1,
  });
  await expect(heading).toBeVisible();

  const history = page.getByRole('table', {
    name: `Wedstrijden tegen ${opponentFixtureName}`,
  });
  await expect(
    history.getByRole('link', { name: opponentFixtureName, exact: true }),
  ).toHaveCount(0);

  const rosterLinks = history.getByRole('link', {
    name: 'ZVC Goldgetters',
    exact: true,
  });
  await expect(rosterLinks).toHaveCount(HOME_AND_AWAY_MATCH_COUNT);
  await Promise.all(
    (await rosterLinks.all()).map((link) =>
      expect(link).toHaveAttribute('href', '/team'),
    ),
  );
  await rosterLinks.first().click();
  await page.waitForURL('/team');
  await expect(
    page.getByRole('heading', { name: 'Team', level: 1 }),
  ).toBeVisible();

  await page.goto(opponentPath);
  const score = history.getByRole('link', {
    name: `Wedstrijd ZVC Goldgetters tegen ${opponentFixtureName}, 2-0`,
  });
  await expect(score).toHaveCSS('text-decoration-line', 'underline');
  const matchHref = (await score.getAttribute('href')) ?? '';
  expect(matchHref).toMatch(/^\/wedstrijden\/\d+$/);
  if (isMobile) {
    await score.tap();
  } else {
    await score
      .locator('xpath=ancestor::tr')
      .getByRole('link', {
        name: 'ZVC Goldgetters',
        exact: true,
      })
      .focus();
    await page.keyboard.press('Tab');
    await expect(score).toBeFocused();
    await expect(score).toHaveCSS('outline-style', 'solid');
    await page.keyboard.press('Enter');
  }
  await page.waitForURL(matchHref);
  await expect(page).toHaveTitle(new RegExp(opponentFixtureName));

  // Verify the opponent links back to its team statistics page from the match scoreboard and H2H table.
  const minMatchOpponentLinks = 3;
  const matchOpponentLinks = page.getByRole('link', {
    name: opponentFixtureName,
    exact: true,
  });
  await expect(matchOpponentLinks.first()).toBeVisible();
  expect(await matchOpponentLinks.count()).toBeGreaterThanOrEqual(
    minMatchOpponentLinks,
  );
  await matchOpponentLinks.first().click();
  await page.waitForURL(opponentPath);
  await expect(heading).toBeVisible();

  // Verify /wedstrijden links teams directly to their team pages while scores open match detail.
  await page.goto('/wedstrijden');
  const matchesOpponentLinks = page.getByRole('link', {
    name: opponentFixtureName,
    exact: true,
  });
  await expect(matchesOpponentLinks.first()).toBeVisible();
  expect(await matchesOpponentLinks.count()).toBeGreaterThanOrEqual(1);
  await matchesOpponentLinks.first().click();
  await page.waitForURL(opponentPath);
  await expect(heading).toBeVisible();
});

const primaryOutlineColors = [
  ['light', 'rgb(17, 17, 17)'],
  ['dark', 'rgb(212, 175, 55)'],
] as const;
primaryOutlineColors.forEach(([colorScheme, outlineColor]) => {
  test(`team links show a primary keyboard outline in ${colorScheme} mode`, async ({
    page,
    isMobile,
  }, testInfo) => {
    test.skip(isMobile, 'Uses the desktop keyboard focus order');
    test.setTimeout(COLD_ROUTE_TIMEOUT_MS);
    await page.emulateMedia({ colorScheme });
    await page.goto(`/statistieken/tegenstanders/${opponentFixtureSlug}`);

    const history = page.getByRole('table', {
      name: `Wedstrijden tegen ${opponentFixtureName}`,
    });
    const score = history.getByRole('link', {
      name: `Wedstrijd ZVC Goldgetters tegen ${opponentFixtureName}, 2-0`,
    });
    const clubLink = score.locator('xpath=ancestor::tr').getByRole('link', {
      name: 'ZVC Goldgetters',
      exact: true,
    });
    await score.focus();
    await page.keyboard.press('Shift+Tab');
    await expect(clubLink).toBeFocused();
    await expect(clubLink).toHaveCSS('outline-style', 'solid');
    await expect(clubLink).toHaveCSS('outline-color', outlineColor);
    await page.screenshot({
      path: testInfo.outputPath(`history-focus-${colorScheme}.png`),
      animations: 'disabled',
    });

    const matchHref = (await score.getAttribute('href')) ?? '';
    expect(matchHref).toMatch(/^\/wedstrijden\/\d+$/);
    await page.goto(matchHref);
    const opponent = page
      .getByRole('link', { name: opponentFixtureName, exact: true })
      .first();
    await expect(opponent).toBeVisible();
    await opponent.focus();
    await page.keyboard.press('Shift+Tab');
    await expect(opponent).not.toBeFocused();
    await page.keyboard.press('Tab');
    await expect(opponent).toBeFocused();
    await expect(opponent).toHaveCSS('outline-style', 'solid');
    await expect(opponent).toHaveCSS('outline-color', outlineColor);
    await page.screenshot({
      path: testInfo.outputPath(`match-focus-${colorScheme}.png`),
      animations: 'disabled',
    });
  });
});

async function assertOpponentsTableLayout({
  page,
  testInfo,
  width,
  colorScheme,
}: {
  page: Page;
  testInfo: TestInfo;
  width: number;
  colorScheme: 'light' | 'dark';
}) {
  const isCompactViewport = width < SM_BREAKPOINT_WIDTH;
  await page.emulateMedia({ colorScheme });
  await page.goto(OPPONENTS_ANCHOR);
  if (colorScheme === 'dark') {
    await expect(page.locator('html')).toHaveClass(/\bdark\b/);
  } else {
    await expect(page.locator('html')).not.toHaveClass(/\bdark\b/);
  }

  const scrollRegion = page.getByRole('region', {
    name: 'Statistieken per tegenstander',
  });
  const opponentLink = scrollRegion.getByRole('link', {
    name: opponentFixtureName,
  });
  await opponentLink.scrollIntoViewIfNeeded();
  await page.evaluate(() => document.fonts.ready);
  await expect(page.getByText(/Wed\. = gespeeld/)).toBeVisible();
  await expect(
    scrollRegion.getByRole('columnheader', {
      name: 'Doelpuntensaldo per wedstrijd',
    }),
  ).toHaveText('±/w');

  const names = await Promise.all(
    [shortOpponentFixtureName, opponentFixtureName].map(async (name) => {
      const nameText = scrollRegion.getByText(name, { exact: true });
      return nameText.evaluate((element) => {
        const text = element.firstChild as Text;
        const range = document.createRange();
        const words = Array.from(text.data.matchAll(/\S+/g), (match) => {
          range.setStart(text, match.index);
          range.setEnd(text, match.index + match[0].length);
          const rects = Array.from(range.getClientRects());
          return {
            word: match[0],
            fragments: rects.length,
            lineTop: rects[0].top,
          };
        });
        return {
          words,
          lines: new Set(words.map(({ lineTop }) => lineTop)).size,
          rowHeight: element.closest('tr')?.getBoundingClientRect().height,
        };
      });
    }),
  );
  names.forEach(({ words }) => {
    expect(words.map(({ fragments }) => fragments)).toEqual(words.map(() => 1));
  });
  expect(names[0].lines).toBe(1);
  if (!isCompactViewport) {
    expect(names[1].lines).toBe(1);
  }

  const layout = await scrollRegion.evaluate((region) => {
    const row = region.querySelector('tbody tr') as HTMLTableRowElement;
    const nameCell = row.cells[0];
    const lastCell = row.cells[row.cells.length - 1];
    const leftBefore = nameCell.getBoundingClientRect().left;
    region.scrollTo({ left: region.scrollWidth, behavior: 'instant' });
    const nameBounds = nameCell.getBoundingClientRect();
    const lastBounds = lastCell.getBoundingClientRect();
    const regionBounds = region.getBoundingClientRect();
    return {
      scrollLeft: region.scrollLeft,
      stickyOffset: Math.abs(nameBounds.left - leftBefore),
      nameWidth: nameBounds.width,
      regionWidth: region.clientWidth,
      scrollWidth: region.scrollWidth,
      numericCellExposed:
        lastBounds.right <= regionBounds.right + 1 &&
        lastBounds.left >= nameBounds.right - 1,
      pageWidth: document.documentElement.scrollWidth,
    };
  });

  await testInfo.attach('opponents-table-layout', {
    body: JSON.stringify({ width, colorScheme, names, ...layout }, null, 2),
    contentType: 'application/json',
  });
  expect(layout.numericCellExposed).toBe(true);
  expect(layout.pageWidth).toBeLessThanOrEqual(width + PIXEL_TOLERANCE);
  if (isCompactViewport) {
    expect(layout.scrollLeft).toBeGreaterThan(0);
    expect(layout.stickyOffset).toBeLessThanOrEqual(PIXEL_TOLERANCE);
    expect(layout.nameWidth).toBeLessThan(
      layout.regionWidth * MAX_STICKY_WIDTH_RATIO,
    );
  } else {
    expect(layout.scrollWidth).toBe(layout.regionWidth);
  }
}

const colorSchemes = ['light', 'dark'] as const;
colorSchemes.forEach((colorScheme) => {
  test(`keeps opponent names and numeric columns readable in ${colorScheme} mode`, async ({
    page,
    isMobile,
  }, testInfo) => {
    const width = isMobile
      ? (page.viewportSize()?.width ?? NARROW_VIEWPORT_WIDTH)
      : DESKTOP_VIEWPORT_WIDTH;
    if (!isMobile) {
      await page.setViewportSize({ width, height: VIEWPORT_HEIGHT });
    }
    await assertOpponentsTableLayout({ page, testInfo, width, colorScheme });
  });

  test(`keeps opponent names and numeric columns readable at 360px in ${colorScheme} mode`, async ({
    page,
  }, testInfo) => {
    await page.setViewportSize({
      width: PHONE_VIEWPORT_WIDTH,
      height: VIEWPORT_HEIGHT,
    });
    await assertOpponentsTableLayout({
      page,
      testInfo,
      width: PHONE_VIEWPORT_WIDTH,
      colorScheme,
    });
  });
});
