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

  const cta = homePage.heroContactCtaLink;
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
