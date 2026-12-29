import { test, expect } from './fixtures';
import type { Page } from '@playwright/test';
import { HomePage } from './pages/home-page';
import { ContactPage } from './pages/contact-page';

async function expectNoHorizontalOverflow(page: Page) {
  const widths = await page.evaluate(() => ({
    innerWidth: window.innerWidth,
    docScrollWidth: document.documentElement.scrollWidth,
    bodyScrollWidth: document.body.scrollWidth,
  }));

  expect(widths.docScrollWidth).toBeLessThanOrEqual(widths.innerWidth + 1);
  expect(widths.bodyScrollWidth).toBeLessThanOrEqual(widths.innerWidth + 1);
}

const MIN_TOUCH_TARGET_PX = 44;
const MIN_MOBILE_VIEWPORT_PX = 320;
const SINGLE_ITEM_LABEL_BREAKPOINT_PX = 370;
const HEADER_WORDMARK_BREAKPOINT_PX = 430;
const HEADER_TEST_WIDTHS = [
  MIN_MOBILE_VIEWPORT_PX,
  SINGLE_ITEM_LABEL_BREAKPOINT_PX - 1,
  SINGLE_ITEM_LABEL_BREAKPOINT_PX,
  HEADER_WORDMARK_BREAKPOINT_PX - 1,
  HEADER_WORDMARK_BREAKPOINT_PX,
];

test('header navigation opens contact page and logo returns home', async ({
  page,
}) => {
  const homePage = new HomePage(page);
  const contactPage = new ContactPage(page);

  await homePage.goto();
  await homePage.openNavMenuIfCollapsed();
  await homePage.contactNavLink.click();

  await expect(page).toHaveURL('/contact');
  await expect(contactPage.heading).toBeVisible();
  await expectNoHorizontalOverflow(page);

  await homePage.logoLink.click();
  await expect(page).toHaveURL('/');
  await expect(homePage.mainHeading).toBeVisible();
});

test('hero CTA opens contact page', async ({ page }) => {
  const homePage = new HomePage(page);
  const contactPage = new ContactPage(page);

  await homePage.goto();
  await homePage.heroContactCtaLink.click();

  await expect(page).toHaveURL('/contact');
  await expect(contactPage.heading).toBeVisible();
  await expectNoHorizontalOverflow(page);
});

test('theme toggle updates html theme class', async ({ page }) => {
  const homePage = new HomePage(page);
  const html = page.locator('html');

  await homePage.goto();

  const hadDarkClassBefore = /\bdark\b/.test(
    (await html.getAttribute('class')) ?? '',
  );

  await homePage.themeToggle.click();

  if (hadDarkClassBefore) {
    await expect(html).not.toHaveClass(/\bdark\b/);
    return;
  }

  await expect(html).toHaveClass(/\bdark\b/);
});

test('mobile header controls fit the real layout at responsive breakpoints', async ({
  page,
}, testInfo) => {
  test.skip(!testInfo.project.use.isMobile, 'Mobile viewport coverage only');

  await page.goto('/');
  const header = page.locator('header');
  const menuToggle = page.getByRole('button', { name: 'Open menu' });
  const brand = header.getByRole('link', { name: 'ZVC Goldgetters' });
  const wordmark = brand.getByText('ZVC Goldgetters', { exact: true });
  const themeToggle = page.getByRole('button', { name: 'Toggle theme' });

  await HEADER_TEST_WIDTHS.reduce<Promise<void>>(
    (previous, width) =>
      previous.then(async () => {
        await page.setViewportSize({ width, height: 900 });
        await expect(menuToggle).toBeVisible();
        await expect(brand).toBeVisible();
        await expect(themeToggle).toBeVisible();
        if (width < HEADER_WORDMARK_BREAKPOINT_PX) {
          await expect(wordmark).toBeHidden();
        } else {
          await expect(wordmark).toBeVisible();
        }

        const [brandBox, menuBox, themeBox] = await Promise.all([
          brand.boundingBox(),
          menuToggle.boundingBox(),
          themeToggle.boundingBox(),
        ]);
        if (!brandBox || !menuBox || !themeBox) {
          throw new Error('Expected all mobile header controls to have bounds');
        }
        expect(menuBox.width).toBeGreaterThanOrEqual(MIN_TOUCH_TARGET_PX);
        expect(menuBox.height).toBeGreaterThanOrEqual(MIN_TOUCH_TARGET_PX);
        expect(themeBox.width).toBeGreaterThanOrEqual(MIN_TOUCH_TARGET_PX);
        expect(themeBox.height).toBeGreaterThanOrEqual(MIN_TOUCH_TARGET_PX);
        expect(brandBox.x + brandBox.width).toBeLessThanOrEqual(menuBox.x);
        expect(menuBox.x + menuBox.width).toBeLessThanOrEqual(themeBox.x);
        await expectNoHorizontalOverflow(page);
      }),
    Promise.resolve(),
  );
});

test('mobile header controls have 44px touch targets without narrow-screen overflow', async ({
  page,
}, testInfo) => {
  test.skip(!testInfo.project.use.isMobile, 'Mobile viewport coverage only');

  await page.goto('/');
  const controls = [
    page.getByRole('button', { name: 'Open menu' }),
    page.getByRole('button', { name: 'Toggle theme' }),
  ];

  await Promise.all(
    controls.map(async (control) => {
      await expect(control).toBeVisible();
      const box = await control.boundingBox();
      expect(box).not.toBeNull();
      expect(box?.width).toBeGreaterThanOrEqual(MIN_TOUCH_TARGET_PX);
      expect(box?.height).toBeGreaterThanOrEqual(MIN_TOUCH_TARGET_PX);
    }),
  );

  await expectNoHorizontalOverflow(page);

  await controls[0].click();
  const closeMenu = page.getByRole('button', { name: 'Sluit menu' });
  await expect(closeMenu).toBeVisible();
  const openBox = await closeMenu.boundingBox();
  expect(openBox).not.toBeNull();
  expect(openBox?.width).toBeGreaterThanOrEqual(MIN_TOUCH_TARGET_PX);
  expect(openBox?.height).toBeGreaterThanOrEqual(MIN_TOUCH_TARGET_PX);
});

const EASE_OUT_CSS_VALUES = new Set([
  'ease-out',
  'cubic-bezier(0, 0, 0.58, 1)',
]);
const SURFACE_ENTER_EASING = 'cubic-bezier(0.2, 0, 0, 1)';
const STATE_CHANGE_SECONDS = 0.15;
const SURFACE_ENTER_SECONDS = 0.24;
const MS_PER_SECOND = 1000;
const TIME_PRECISION = 3;
const BOX_PRECISION = 1;
const REDUCED_MOTION_MAX_SECONDS = 0.0001;

type BoundingBox = { x: number; y: number; width: number; height: number };

function parseCssTimeSeconds(raw: string): number {
  const first = raw.split(',')[0]?.trim() ?? '0s';
  if (first.endsWith('ms')) {
    return Number.parseFloat(first) / MS_PER_SECOND;
  }
  return Number.parseFloat(first);
}

function firstCssValue(raw: string): string {
  return (raw.split(',')[0] ?? '').trim();
}

function expectStableBox(
  before: BoundingBox | null,
  after: BoundingBox | null,
): void {
  expect(before).not.toBeNull();
  expect(after).not.toBeNull();
  if (!before || !after) {
    return;
  }
  expect(after.x).toBeCloseTo(before.x, BOX_PRECISION);
  expect(after.y).toBeCloseTo(before.y, BOX_PRECISION);
  expect(after.width).toBeCloseTo(before.width, BOX_PRECISION);
  expect(after.height).toBeCloseTo(before.height, BOX_PRECISION);
}

test('applies state-change and surface-enter motion tokens with zero layout shift and Escape focus restore', async ({
  page,
}) => {
  const homePage = new HomePage(page);
  await homePage.goto();

  const cta = homePage.heroPrimaryCtaLink;
  await expect(cta).toBeVisible();
  const ctaStyles = await cta.evaluate((el) => {
    const computed = getComputedStyle(el);
    return {
      transitionDuration: computed.transitionDuration,
      transitionTimingFunction: computed.transitionTimingFunction,
      transitionProperty: computed.transitionProperty,
    };
  });
  expect(parseCssTimeSeconds(ctaStyles.transitionDuration)).toBeCloseTo(
    STATE_CHANGE_SECONDS,
    TIME_PRECISION,
  );
  expect(
    EASE_OUT_CSS_VALUES.has(firstCssValue(ctaStyles.transitionTimingFunction)),
  ).toBe(true);
  expect(ctaStyles.transitionProperty).toContain('opacity');

  const ctaBefore = await cta.boundingBox();
  await cta.hover();
  const ctaAfter = await cta.boundingBox();
  expectStableBox(ctaBefore, ctaAfter);

  if (await homePage.navMenuToggle.isVisible()) {
    const toggle = homePage.navMenuToggle;
    const toggleStyles = await toggle.evaluate((el) => {
      const computed = getComputedStyle(el);
      return {
        transitionDuration: computed.transitionDuration,
        transitionTimingFunction: computed.transitionTimingFunction,
      };
    });
    expect(parseCssTimeSeconds(toggleStyles.transitionDuration)).toBeCloseTo(
      STATE_CHANGE_SECONDS,
      TIME_PRECISION,
    );
    expect(
      EASE_OUT_CSS_VALUES.has(
        firstCssValue(toggleStyles.transitionTimingFunction),
      ),
    ).toBe(true);

    await toggle.click();
    const mobileNav = page.locator('#mobile-site-nav');
    await expect(mobileNav).toBeVisible();

    const mobileNavStyles = await mobileNav.evaluate((el) => {
      const computed = getComputedStyle(el);
      return {
        animationName: computed.animationName,
        animationDuration: computed.animationDuration,
        animationTimingFunction: computed.animationTimingFunction,
      };
    });
    expect(mobileNavStyles.animationName).toBe('surface-enter');
    expect(parseCssTimeSeconds(mobileNavStyles.animationDuration)).toBeCloseTo(
      SURFACE_ENTER_SECONDS,
      TIME_PRECISION,
    );
    expect(mobileNavStyles.animationTimingFunction).toBe(SURFACE_ENTER_EASING);

    await mobileNav.locator('a').first().focus();
    await page.keyboard.press('Escape');
    await expect(mobileNav).toBeHidden();
    await expect(toggle).toBeFocused();
  } else {
    const navLink = page
      .getByRole('navigation', { name: 'Hoofdnavigatie' })
      .getByRole('link', { name: /^contact$/i });
    const navBefore = await navLink.boundingBox();
    const navStyles = await navLink.evaluate((el) => {
      const computed = getComputedStyle(el);
      return {
        transitionDuration: computed.transitionDuration,
        transitionTimingFunction: computed.transitionTimingFunction,
      };
    });
    expect(parseCssTimeSeconds(navStyles.transitionDuration)).toBeCloseTo(
      STATE_CHANGE_SECONDS,
      TIME_PRECISION,
    );
    expect(
      EASE_OUT_CSS_VALUES.has(
        firstCssValue(navStyles.transitionTimingFunction),
      ),
    ).toBe(true);
    await navLink.hover();
    const navAfter = await navLink.boundingBox();
    expectStableBox(navBefore, navAfter);
  }

  await expectNoHorizontalOverflow(page);

  await page.goto('/wedstrijden');
  const agendaTrigger = page.locator('[data-slot="dropdown-menu-trigger"]');
  await expect(agendaTrigger).toBeVisible();
  const triggerBefore = await agendaTrigger.boundingBox();
  await agendaTrigger.click();

  const agendaMenu = page.getByRole('menu', { name: /agenda/i });
  await expect(agendaMenu).toBeVisible();
  await expect(agendaTrigger).toHaveAttribute('data-state', 'open');

  const menuStyles = await agendaMenu.evaluate((el) => {
    const computed = getComputedStyle(el);
    return {
      animationName: computed.animationName,
      animationDuration: computed.animationDuration,
      animationTimingFunction: computed.animationTimingFunction,
    };
  });
  expect(menuStyles.animationName).toBe('surface-enter');
  expect(parseCssTimeSeconds(menuStyles.animationDuration)).toBeCloseTo(
    SURFACE_ENTER_SECONDS,
    TIME_PRECISION,
  );
  expect(menuStyles.animationTimingFunction).toBe(SURFACE_ENTER_EASING);

  await expect
    .poll(() =>
      agendaTrigger
        .locator('svg')
        .last()
        .evaluate((el) => {
          const computed = getComputedStyle(el);
          return computed.rotate !== 'none'
            ? computed.rotate
            : computed.transform;
        }),
    )
    .toBe('180deg');

  const triggerAfter = await agendaTrigger.boundingBox();
  expectStableBox(triggerBefore, triggerAfter);

  await page.keyboard.press('Escape');
  await expect(agendaMenu).toBeHidden();
  await expect(agendaTrigger).toBeFocused();
  await expectNoHorizontalOverflow(page);
});

test.describe('prefers-reduced-motion: reduce', () => {
  test.use({ reducedMotion: 'reduce' });

  test('disables smooth scroll and collapses transitions and animations', async ({
    page,
  }) => {
    const homePage = new HomePage(page);
    await homePage.goto();

    const reducedState = await page.evaluate(() => {
      const rootStyle = getComputedStyle(document.documentElement);
      const goldEl = document.querySelector('.text-gold');
      const goldStyle = goldEl ? getComputedStyle(goldEl) : null;
      return {
        scrollBehavior: rootStyle.scrollBehavior,
        goldAnimationName: goldStyle?.animationName ?? null,
        goldAnimationDuration: goldStyle?.animationDuration ?? null,
      };
    });

    expect(reducedState.scrollBehavior).toBe('auto');
    if (reducedState.goldAnimationName !== null) {
      const goldCollapsed =
        reducedState.goldAnimationName === 'none' ||
        parseCssTimeSeconds(reducedState.goldAnimationDuration ?? '0s') <=
          REDUCED_MOTION_MAX_SECONDS;
      expect(goldCollapsed).toBe(true);
    }

    const ctaTransitionDuration = await homePage.heroContactCtaLink.evaluate(
      (el) => getComputedStyle(el).transitionDuration,
    );
    expect(parseCssTimeSeconds(ctaTransitionDuration)).toBeLessThanOrEqual(
      REDUCED_MOTION_MAX_SECONDS,
    );

    if (await homePage.navMenuToggle.isVisible()) {
      await homePage.navMenuToggle.click();
      const mobileNav = page.locator('#mobile-site-nav');
      await expect(mobileNav).toBeVisible();
      const mobileNavDuration = await mobileNav.evaluate(
        (el) => getComputedStyle(el).animationDuration,
      );
      expect(parseCssTimeSeconds(mobileNavDuration)).toBeLessThanOrEqual(
        REDUCED_MOTION_MAX_SECONDS,
      );
    }

    await expectNoHorizontalOverflow(page);
  });
});

const MOBILE_320_WIDTH = 320;
const ESCAPE_MOTION_MODES = ['no-preference', 'reduce'] as const;

ESCAPE_MOTION_MODES.forEach((reducedMotion) => {
  test.describe(`mobile Escape with motion ${reducedMotion}`, () => {
    test.use({ reducedMotion });

    test('dismisses the focused menu and preserves contact field focus', async ({
      page,
    }) => {
      test.skip(
        (page.viewportSize()?.width ?? 0) !== MOBILE_320_WIDTH,
        '320px mobile projects',
      );
      const contact = new ContactPage(page);
      await contact.goto();
      const toggle = page.getByRole('button', { name: /^(open|sluit) menu$/i });
      const nav = page.getByRole('navigation', { name: 'Mobiele navigatie' });
      await toggle.click();
      await contact.nameInput.focus();
      await contact.nameInput.press('Escape');
      await expect(contact.nameInput).toBeFocused();
      await expect(nav).toBeVisible();

      await nav.getByRole('link').first().press('Escape');
      await expect(nav).toHaveCount(0);
      await expect(toggle).toBeFocused();

      await page.goto('/wedstrijden');
      await toggle.click();
      const agenda = page.getByRole('button', { name: /agenda/i });
      await agenda.press('Enter');
      const menu = page.getByRole('menu', { name: /agenda/i });
      await expect(menu).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(menu).toHaveCount(0);
      await expect(agenda).toBeFocused();
      await expect(nav).toBeVisible();

      await agenda.click();
      await expect(menu).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(menu).toHaveCount(0);
      await toggle.press('Escape');
      await expect(nav).toHaveCount(0);
      await expect(toggle).toBeFocused();
    });
  });
});

const SHORT_PAGE_VIEWPORT_HEIGHT = 1900;
const SCROLLBAR_CENTER = 0.5;
const SCROLLBAR_TRACK_CLICK_FRACTION = 0.85;
const SCROLLBAR_PAGE_SCROLL_SETTLE_MS = 350;

const testWithVisibleScrollbar = test.extend({
  launchOptions: async ({ launchOptions, browserName }, setLaunchOptions) => {
    await setLaunchOptions(
      browserName === 'chromium'
        ? { ...launchOptions, ignoreDefaultArgs: ['--hide-scrollbars'] }
        : launchOptions,
    );
  },
});

testWithVisibleScrollbar(
  'keeps header logo aligned and container widths matched between /team and /wedstrijden',
  async ({ browserName, page }, testInfo) => {
    const homePage = new HomePage(page);
    const measure = () =>
      page.evaluate(() => {
        const logo = document.querySelector('header a[href="/"] img');
        const mainContainer = document.querySelector('main [class*="max-w-"]');
        const logoRect = logo?.getBoundingClientRect();
        const mainRect = mainContainer?.getBoundingClientRect();
        const bodyRect = document.body.getBoundingClientRect();
        const bodyStyle = getComputedStyle(document.body);
        const clientScrollbarWidth =
          window.innerWidth - document.documentElement.clientWidth;
        const bodyScrollbarWidth = window.innerWidth - bodyRect.width;
        return {
          scrollbarGutter: getComputedStyle(document.documentElement)
            .scrollbarGutter,
          // Headless Chromium keeps clientWidth === innerWidth with scrollbar-gutter: stable while shrinking body.
          scrollbarReservedWidth: Math.max(
            clientScrollbarWidth,
            bodyScrollbarWidth,
          ),
          scrollHeight: document.documentElement.scrollHeight,
          innerHeight: window.innerHeight,
          innerWidth: window.innerWidth,
          bodyMarginRight: bodyStyle.marginRight,
          bodyPaddingRight: bodyStyle.paddingRight,
          removedBarSize: bodyStyle
            .getPropertyValue('--removed-body-scroll-bar-size')
            .trim(),
          logoX: logoRect?.x ?? null,
          mainWidth: mainRect?.width ?? null,
          mainMaxWidth: mainContainer
            ? getComputedStyle(mainContainer).maxWidth
            : null,
        };
      });
    const hasClassicScrollbar =
      browserName === 'chromium' && !testInfo.project.use.isMobile;
    const expectClassicGutter = (reservedWidth: number) => {
      // The test stylesheet forces a classic gutter in desktop Chromium.
      if (hasClassicScrollbar) {
        expect(reservedWidth).toBeGreaterThan(0);
      }
    };

    await page.goto('/team');
    await expect(
      page.getByRole('heading', { level: 1, name: 'Team' }),
    ).toBeVisible();
    if (hasClassicScrollbar) {
      // Only Chromium needs the test scrollbar. WebKit can switch from
      // overlay to classic when recreating a custom scrollbar on unlock.
      await page.addStyleTag({
        content:
          'html::-webkit-scrollbar { width: 15px; height: 15px; } html::-webkit-scrollbar-thumb { background: rgba(128, 128, 128, 0.4); }',
      });
    }
    const teamStart = await measure();
    expect(teamStart.scrollbarGutter).toBe('stable');
    expectClassicGutter(teamStart.scrollbarReservedWidth);
    expect(teamStart.mainMaxWidth).toBe('1024px');
    await expectNoHorizontalOverflow(page);

    // Use a tall viewport so /team stays shorter than innerHeight even with seeded reserve players (PR #337).
    const originalViewport = page.viewportSize();
    if (originalViewport) {
      await page.setViewportSize({
        width: originalViewport.width,
        height: SHORT_PAGE_VIEWPORT_HEIGHT,
      });
      const shortTeam = await measure();
      expect(shortTeam.scrollHeight).toBeLessThanOrEqual(shortTeam.innerHeight);
      expectClassicGutter(shortTeam.scrollbarReservedWidth);
      expect(shortTeam.logoX).toBeCloseTo(teamStart.logoX ?? -1, BOX_PRECISION);
      expect(shortTeam.mainWidth).toBeCloseTo(
        teamStart.mainWidth ?? -1,
        BOX_PRECISION,
      );
      await page.setViewportSize(originalViewport);
    }

    await homePage.openNavMenuIfCollapsed();
    await page
      .getByRole('link', { name: 'Wedstrijden' })
      .filter({ visible: true })
      .first()
      .click();
    await expect(page).toHaveURL('/wedstrijden');
    await expect(
      page.getByRole('heading', { level: 1, name: 'Wedstrijden' }),
    ).toBeVisible();
    await page.evaluate(() => {
      const main = document.querySelector('main');
      if (main && !document.getElementById('scrollbar-regression-spacer')) {
        const spacer = document.createElement('div');
        spacer.setAttribute('id', 'scrollbar-regression-spacer');
        spacer.setAttribute('style', 'height: 1200px');
        spacer.setAttribute('aria-hidden', 'true');
        main.appendChild(spacer);
      }
    });
    const matches = await measure();
    expect(matches.mainMaxWidth).toBe('1024px');
    expectClassicGutter(matches.scrollbarReservedWidth);
    expect(matches.scrollHeight).toBeGreaterThan(matches.innerHeight);
    expect(matches.logoX).toBeCloseTo(teamStart.logoX ?? -1, BOX_PRECISION);
    expect(matches.mainWidth).toBeCloseTo(
      teamStart.mainWidth ?? -1,
      BOX_PRECISION,
    );
    await expectNoHorizontalOverflow(page);

    // Mirror react-remove-scroll-bar's late (0,1,1) injection on classic desktop scrollbars.
    await page.evaluate(() => {
      const style = document.createElement('style');
      style.setAttribute('id', 'simulated-scroll-lock-style');
      style.append(
        document.createTextNode(
          'body[data-scroll-locked] { margin-right: 15px !important; padding-right: 15px !important; --removed-body-scroll-bar-size: 15px; }',
        ),
      );
      document.head.appendChild(style);
    });
    const agendaTrigger = page.locator('[data-slot="dropdown-menu-trigger"]');
    await expect(agendaTrigger).toBeVisible();
    const agendaBefore = await agendaTrigger.boundingBox();
    await agendaTrigger.click();
    const agendaMenu = page.getByRole('menu', { name: /agenda/i });
    await expect(agendaMenu).toBeVisible();
    await expect(page.locator('body')).toHaveAttribute(
      'data-scroll-locked',
      /^[1-9]\d*$/,
    );

    await expect(page.locator('html')).toHaveCSS('overflow-y', 'hidden');
    const matchesWithAgenda = await measure();
    const agendaAfter = await agendaTrigger.boundingBox();
    expectClassicGutter(matchesWithAgenda.scrollbarReservedWidth);
    expect(matchesWithAgenda.bodyMarginRight).toBe('0px');
    expect(matchesWithAgenda.bodyPaddingRight).toBe('0px');
    expect(matchesWithAgenda.removedBarSize).toBe('0px');
    expect(matchesWithAgenda.logoX).toBeCloseTo(
      teamStart.logoX ?? -1,
      BOX_PRECISION,
    );
    expect(matchesWithAgenda.mainWidth).toBeCloseTo(
      teamStart.mainWidth ?? -1,
      BOX_PRECISION,
    );
    expect(agendaAfter).not.toBeNull();
    expect(agendaBefore).not.toBeNull();
    if (agendaBefore && agendaAfter) {
      expect(agendaAfter.x).toBeCloseTo(agendaBefore.x, BOX_PRECISION);
    }
    await expectNoHorizontalOverflow(page);

    // Click below the thumb in the real viewport scrollbar. A wheel event
    // would be intercepted by Radix and would miss the original regression.
    const clickScrollbarTrack = () =>
      page.mouse.click(
        matches.innerWidth - matches.scrollbarReservedWidth * SCROLLBAR_CENTER,
        matches.innerHeight * SCROLLBAR_TRACK_CLICK_FRACTION,
      );
    const readScrollY = () => page.evaluate(() => window.scrollY);
    const scrollYWithAgenda = await readScrollY();
    if (hasClassicScrollbar) {
      await clickScrollbarTrack();
      await page.evaluate(
        (settleMs) => new Promise((resolve) => setTimeout(resolve, settleMs)),
        SCROLLBAR_PAGE_SCROLL_SETTLE_MS,
      );
      expect(await readScrollY(), 'scroll position with Agenda open').toBe(
        scrollYWithAgenda,
      );

      // The empty gutter can count as an outside click once the bar is hidden.
      // Reopen if needed so recovery is still tested through Escape.
      if (!(await agendaMenu.isVisible())) {
        await agendaTrigger.click();
        await expect(agendaMenu).toBeVisible();
      }
    }

    await page.keyboard.press('Escape');
    await expect(agendaMenu).toBeHidden();
    await expect(page.locator('body')).not.toHaveAttribute(
      'data-scroll-locked',
      /.+/,
    );
    await expect(page.locator('html')).toHaveCSS('overflow-y', 'scroll');
    await page.evaluate(() => {
      document.getElementById('simulated-scroll-lock-style')?.remove();
    });
    if (hasClassicScrollbar) {
      await clickScrollbarTrack();
      await expect.poll(readScrollY).toBeGreaterThan(scrollYWithAgenda);
      await page.evaluate(() =>
        window.scrollTo({ top: 0, behavior: 'instant' }),
      );
    }

    await homePage.openNavMenuIfCollapsed();
    await page
      .getByRole('link', { name: 'Team' })
      .filter({ visible: true })
      .first()
      .click();
    await expect(page).toHaveURL('/team');
    await expect(
      page.getByRole('heading', { level: 1, name: 'Team' }),
    ).toBeVisible();
    const teamReturn = await measure();
    expectClassicGutter(teamReturn.scrollbarReservedWidth);
    expect(teamReturn.logoX).toBeCloseTo(teamStart.logoX ?? -1, BOX_PRECISION);
    expect(teamReturn.mainWidth).toBeCloseTo(
      teamStart.mainWidth ?? -1,
      BOX_PRECISION,
    );
    await expectNoHorizontalOverflow(page);
  },
);
