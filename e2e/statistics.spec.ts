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
const MIN_NON_TEXT_CONTRAST = 3;
const MIN_TEXT_CONTRAST = 4.5;

test('320px opponent table scroll region remains keyboard reachable and scrollable', async ({
  page,
}) => {
  await page.setViewportSize({
    width: NARROW_VIEWPORT_WIDTH,
    height: VIEWPORT_HEIGHT,
  });
  await page.goto(OPPONENTS_ANCHOR);

  const region = page.getByRole('region', {
    name: 'Statistieken per tegenstander',
  });
  await expect(region).toBeVisible();
  await expect(region).toHaveAttribute('tabindex', '0');
  const dimensions = await region.evaluate((element) => ({
    clientWidth: element.clientWidth,
    scrollWidth: element.scrollWidth,
  }));
  expect(dimensions.scrollWidth).toBeGreaterThan(dimensions.clientWidth);

  await region.focus();
  await expect(region).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await expect
    .poll(() => region.evaluate((element) => element.scrollLeft))
    .toBeGreaterThan(0);
});
const PRIMARY_OUTLINE_COLORS = {
  light: 'rgb(17, 17, 17)',
  dark: 'rgb(212, 175, 55)',
} as const;
const MUTED_TEXT_COLORS = {
  light: 'rgb(96, 94, 94)',
  dark: 'rgb(158, 155, 154)',
} as const;

type ColorScheme = keyof typeof PRIMARY_OUTLINE_COLORS;
type Rgba = [number, number, number, number];
type Rgb = [number, number, number];

const MAX_CHANNEL = 255;
const SRGB_THRESHOLD = 0.04045;
const SRGB_LOW_DIVISOR = 12.92;
const SRGB_OFFSET = 0.055;
const SRGB_SCALE = 1.055;
const SRGB_EXPONENT = 2.4;
const LUM_R = 0.2126;
const LUM_G = 0.7152;
const LUM_B = 0.0722;
const LUM_OFFSET = 0.05;
const CONTRAST_DECIMALS = 2;
const ALPHA_GROUP = 4;
const RED_GROUP = 1;
const GREEN_GROUP = 2;
const BLUE_GROUP = 3;
const BLUE_CHANNEL_INDEX = 2;

function parseCssColor(value: string): Rgba {
  const match = value.match(
    /rgba?\(\s*([\d.]+),\s*([\d.]+),\s*([\d.]+)(?:,\s*([\d.]+))?\s*\)/,
  );
  if (!match) {
    throw new Error(`Unsupported color value: ${value}`);
  }
  const alphaMatch = match[ALPHA_GROUP] as string | undefined;
  return [
    Number(match[RED_GROUP]),
    Number(match[GREEN_GROUP]),
    Number(match[BLUE_GROUP]),
    alphaMatch === undefined ? 1 : Number(alphaMatch),
  ];
}

function relativeLuminance([red, green, blue]: Rgb): number {
  const linearize = (channel: number): number => {
    const normalized = channel / MAX_CHANNEL;
    return normalized <= SRGB_THRESHOLD
      ? normalized / SRGB_LOW_DIVISOR
      : ((normalized + SRGB_OFFSET) / SRGB_SCALE) ** SRGB_EXPONENT;
  };
  return (
    LUM_R * linearize(red) + LUM_G * linearize(green) + LUM_B * linearize(blue)
  );
}

function computeContrastFromLayers(
  foregroundValue: string,
  backgroundLayers: readonly string[],
): { foreground: string; background: string; ratio: number } {
  const initialBackdrop: Rgb = [MAX_CHANNEL, MAX_CHANNEL, MAX_CHANNEL];
  const backdrop = backgroundLayers
    .toReversed()
    .reduce<Rgb>((currentBackdrop, layer) => {
      const [red, green, blue, alpha] = parseCssColor(layer);
      return [
        red * alpha + currentBackdrop[0] * (1 - alpha),
        green * alpha + currentBackdrop[1] * (1 - alpha),
        blue * alpha + currentBackdrop[BLUE_CHANNEL_INDEX] * (1 - alpha),
      ];
    }, initialBackdrop);
  const [fgRed, fgGreen, fgBlue, fgAlpha] = parseCssColor(foregroundValue);
  const effectiveFg: Rgb = [
    fgRed * fgAlpha + backdrop[0] * (1 - fgAlpha),
    fgGreen * fgAlpha + backdrop[1] * (1 - fgAlpha),
    fgBlue * fgAlpha + backdrop[BLUE_CHANNEL_INDEX] * (1 - fgAlpha),
  ];
  const fgLum = relativeLuminance(effectiveFg);
  const bgLum = relativeLuminance(backdrop);
  const lighter = Math.max(fgLum, bgLum);
  const darker = Math.min(fgLum, bgLum);
  return {
    foreground: foregroundValue,
    background: `rgb(${Math.round(backdrop[0])}, ${Math.round(backdrop[1])}, ${Math.round(backdrop[BLUE_CHANNEL_INDEX])})`,
    ratio: Number(
      ((lighter + LUM_OFFSET) / (darker + LUM_OFFSET)).toFixed(
        CONTRAST_DECIMALS,
      ),
    ),
  };
}

async function measureContrastAgainstSurface(
  locator: ReturnType<Page['locator']>,
  cssProperty: 'color' | 'outlineColor',
): Promise<{
  foreground: string;
  background: string;
  ratio: number;
}> {
  const sample = await locator.evaluate((element, property) => {
    const collectLayers = (node: Element | null): string[] => {
      if (!node) {
        return [];
      }
      const bg = getComputedStyle(node).backgroundColor;
      if (bg === 'rgba(0, 0, 0, 0)' || bg === 'transparent') {
        return collectLayers(node.parentElement);
      }
      return bg.startsWith('rgb(')
        ? [bg]
        : [bg, ...collectLayers(node.parentElement)];
    };
    // Measure against the adjacent backdrop for outlines, or the element's own fill for text.
    const startNode =
      property === 'outlineColor' ? element.parentElement : element;
    return {
      foreground: getComputedStyle(element)[property],
      layers: collectLayers(startNode),
    };
  }, cssProperty);
  return computeContrastFromLayers(sample.foreground, sample.layers);
}

async function expectPrimaryOutlineFocus(
  locator: ReturnType<Page['locator']>,
  colorScheme: ColorScheme,
) {
  const expectedColor = PRIMARY_OUTLINE_COLORS[colorScheme];
  await expect(locator).toBeFocused();
  await expect(locator).toHaveCSS('outline-style', 'solid');
  await expect(locator).toHaveCSS('outline-color', expectedColor);
  const contrast = await measureContrastAgainstSurface(locator, 'outlineColor');
  expect(contrast.foreground).toBe(expectedColor);
  expect(contrast.ratio).toBeGreaterThanOrEqual(MIN_NON_TEXT_CONTRAST);
  return contrast;
}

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

test('the legacy opponents URL and statistics breadcrumb reach the all-seasons section', async ({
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

  const redirect = await page.request.get('/statistieken/tegenstanders', {
    maxRedirects: 0,
  });
  expect(redirect.status()).toBe(308);
  const destination = new URL(
    redirect.headers().location ?? '',
    redirect.url(),
  );
  expect(`${destination.pathname}${destination.hash}`).toBe(OPPONENTS_ANCHOR);

  const response = await page.goto('/statistieken/tegenstanders');
  expect(response?.status()).toBe(OK_STATUS);
  await expectOpponentsSection();

  await page.getByRole('link', { name: opponentFixtureName }).click();
  await page.waitForURL(`/statistieken/tegenstanders/${opponentFixtureSlug}`);
  const breadcrumb = page.getByRole('navigation', { name: 'Navigatiepad' });
  const parentLink = breadcrumb.getByRole('link', {
    name: 'Statistieken',
    exact: true,
  });
  await expect(parentLink).toHaveAttribute(
    'href',
    '/statistieken/all#tegenstanders',
  );
  await expect(breadcrumb.locator('[aria-current="page"]')).toHaveText(
    opponentFixtureName,
  );
  await parentLink.focus();
  await page.keyboard.press('Enter');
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

test('opens a match from opponent history and team links from its detail page', async ({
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

  const historyMatchLinks = history.getByRole('link');
  await expect(historyMatchLinks).toHaveCount(HOME_AND_AWAY_MATCH_COUNT);
  const match = history.getByRole('link', {
    name: new RegExp(
      `Wedstrijd ZVC Goldgetters tegen ${opponentFixtureName}, 2-0, `,
    ),
  });
  const matchHref = (await match.getAttribute('href')) ?? '';
  expect(matchHref).toMatch(/^\/wedstrijden\/\d+$/);
  if (isMobile) {
    await match.tap();
  } else {
    await match.focus();
    await expect(match).toBeFocused();
    await expect(match).toHaveCSS('outline-style', 'solid');
    await expect(match).toHaveCSS('outline-width', '2px');
    await page.keyboard.press('Enter');
  }
  await page.waitForURL(matchHref);
  await expect(page).toHaveTitle(new RegExp(opponentFixtureName));

  // Verify the opponent links back to its team statistics page from the match scoreboard and H2H table.
  const minMatchOpponentLinks = 2;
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

  // Verify /wedstrijden presents each match as a single match-detail link.
  await page.goto('/wedstrijden');
  const matchesOpponentLink = page
    .locator('a[href^="/wedstrijden/"]:visible')
    .filter({ hasText: opponentFixtureName })
    .first();
  await expect(matchesOpponentLink).toBeVisible();
  await expect(matchesOpponentLink).toHaveAttribute(
    'href',
    /^\/wedstrijden\/\d+(?:\?.*)?$/,
  );
  if (!isMobile) {
    await expect(
      matchesOpponentLink.locator('xpath=ancestor::tr').getByRole('link'),
    ).toHaveCount(1);
  }
  await matchesOpponentLink.click();
  await expect(page).toHaveURL(/\/wedstrijden\/\d+(?:\?.*)?$/);
});

const primaryOutlineColors = [
  ['light', PRIMARY_OUTLINE_COLORS.light],
  ['dark', PRIMARY_OUTLINE_COLORS.dark],
] as const;
primaryOutlineColors.forEach(([colorScheme, outlineColor]) => {
  test(`match-row, scroll-region, and team controls show a primary keyboard outline in ${colorScheme} mode`, async ({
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
    const match = history.getByRole('link', {
      name: new RegExp(
        `Wedstrijd ZVC Goldgetters tegen ${opponentFixtureName}, 2-0, `,
      ),
    });
    await match.focus();
    await expect(match).toBeFocused();
    await expect(match).toHaveCSS('outline-style', 'solid');
    await expect(match).toHaveCSS('outline-width', '2px');
    const historyMatchFocus = await match.evaluate((element) => ({
      outlineColor: getComputedStyle(element).outlineColor,
      outlineWidth: getComputedStyle(element).outlineWidth,
    }));
    await page.screenshot({
      path: testInfo.outputPath(`history-focus-${colorScheme}.png`),
      animations: 'disabled',
    });
    const matchHref = (await match.getAttribute('href')) ?? '';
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
    const matchTeamFocus = await expectPrimaryOutlineFocus(
      opponent,
      colorScheme,
    );
    await page.screenshot({
      path: testInfo.outputPath(`match-focus-${colorScheme}.png`),
      animations: 'disabled',
    });

    await page.goto(OPPONENTS_ANCHOR);
    const scrollRegion = page.getByRole('region', {
      name: 'Statistieken per tegenstander',
    });
    const firstOpponentLink = scrollRegion.getByRole('link').first();
    await scrollRegion.scrollIntoViewIfNeeded();
    await firstOpponentLink.focus();
    await page.keyboard.press('Shift+Tab');
    const opponentsScrollFocus = await expectPrimaryOutlineFocus(
      scrollRegion,
      colorScheme,
    );
    await page.screenshot({
      path: testInfo.outputPath(`opponents-scroll-focus-${colorScheme}.png`),
      animations: 'disabled',
    });

    await page.goto('/wedstrijden');
    const fixtureMatchLink = page
      .locator('a[href^="/wedstrijden/"]:visible')
      .filter({ hasText: shortOpponentFixtureName })
      .first();
    await fixtureMatchLink.scrollIntoViewIfNeeded();
    await fixtureMatchLink.focus();
    await expect(fixtureMatchLink).toBeFocused();
    await expect(fixtureMatchLink).toHaveCSS('outline-style', 'solid');
    await expect(fixtureMatchLink).toHaveCSS('outline-width', '2px');
    const fixtureDateFocus = await fixtureMatchLink.evaluate((element) => ({
      outlineColor: getComputedStyle(element).outlineColor,
      outlineWidth: getComputedStyle(element).outlineWidth,
    }));
    await page.screenshot({
      path: testInfo.outputPath(`matches-date-focus-${colorScheme}.png`),
      animations: 'disabled',
    });

    await testInfo.attach(`keyboard-focus-contrast-${colorScheme}`, {
      body: JSON.stringify(
        {
          colorScheme,
          outlineColor,
          historyMatchFocus,
          matchTeamFocus,
          opponentsScrollFocus,
          fixtureDateFocus,
        },
        null,
        2,
      ),
      contentType: 'application/json',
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

  const zeroCellSamples = await scrollRegion
    .getByRole('row')
    .filter({ hasText: shortOpponentFixtureName })
    .locator('td span')
    .evaluateAll((elements) => {
      const collectLayers = (node: Element | null): string[] => {
        if (!node) {
          return [];
        }
        const bg = getComputedStyle(node).backgroundColor;
        if (bg === 'rgba(0, 0, 0, 0)' || bg === 'transparent') {
          return collectLayers(node.parentElement);
        }
        return bg.startsWith('rgb(')
          ? [bg]
          : [bg, ...collectLayers(node.parentElement)];
      };
      return elements
        .filter((element) =>
          /^(?:0|0%|0\.00)$/.test(element.textContent.trim()),
        )
        .map((element) => ({
          text: element.textContent.trim(),
          foreground: getComputedStyle(element).color,
          layers: collectLayers(element),
        }));
    });

  const zeroCellChecks = zeroCellSamples.map(({ text, foreground, layers }) => {
    const contrast = computeContrastFromLayers(foreground, layers);
    return {
      text,
      color: contrast.foreground,
      background: contrast.background,
      ratio: contrast.ratio,
    };
  });

  expect(zeroCellChecks.length).toBeGreaterThan(0);
  zeroCellChecks.forEach((cell) => {
    expect(cell.color).toBe(MUTED_TEXT_COLORS[colorScheme]);
    expect(cell.ratio).toBeGreaterThanOrEqual(MIN_TEXT_CONTRAST);
  });

  await testInfo.attach('opponents-table-layout', {
    body: JSON.stringify(
      { width, colorScheme, names, zeroCellChecks, ...layout },
      null,
      2,
    ),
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
