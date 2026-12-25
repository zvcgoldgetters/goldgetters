import { test, expect } from './fixtures';

const OK_STATUS = 200;

test('/statistieken renders the statistics page cleanly', async ({ page }) => {
  const response = await page.goto('/statistieken');
  expect(response?.status()).toBe(OK_STATUS);
  await expect(page).toHaveURL('/statistieken');
  await expect(
    page.getByRole('heading', { name: 'Statistieken', level: 1 }),
  ).toBeVisible();

  const hasOverflow = await page.evaluate(
    () =>
      document.documentElement.scrollWidth > window.innerWidth + 1 ||
      document.body.scrollWidth > window.innerWidth + 1,
  );
  expect(hasOverflow).toBe(false);
});

const allSeasonsPath = '/statistieken/all';
const seasonPath = /\/statistieken\/1(?:\?|$)/;
const loadingText = '2024-2025 laden…';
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
        await listbox
          .getByRole('option', { name: 'Seizoen 2024-2025' })
          .click();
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
          await expect(picker).toHaveText('Seizoen 2024-2025');
          await expect(status).toHaveText('Statistieken voor 2024-2025');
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

test('/statistieken/tegenstanders renders the public statistics route', async ({
  page,
}) => {
  const response = await page.goto('/statistieken/tegenstanders');
  expect(response?.status()).toBe(OK_STATUS);
  await expect(page).toHaveURL('/statistieken/tegenstanders');
  await expect(
    page.getByRole('heading', { name: 'Statistieken tegenstanders', level: 1 }),
  ).toBeVisible();
  const table = page.getByRole('table');
  if ((await table.count()) > 0) {
    await expect(table).toBeVisible();
    const region = page.getByRole('region', {
      name: 'Statistieken per tegenstander',
    });
    await expect(region).toHaveAttribute('tabindex', '0');
    const hasTableOverflow = await region.evaluate(
      (element) => element.scrollWidth > element.clientWidth,
    );
    if (hasTableOverflow) {
      await region.focus();
      await expect(region).toBeFocused();
      const initialScrollLeft = await region.evaluate(
        (element) => element.scrollLeft,
      );
      await region.press('ArrowRight');
      await expect
        .poll(() => region.evaluate((element) => element.scrollLeft))
        .toBeGreaterThan(initialScrollLeft);
    }
  } else {
    await expect(
      page.getByText(
        'Er zijn nog geen uitslagen per tegenstander beschikbaar.',
      ),
    ).toBeVisible();
  }

  const hasOverflow = await page.evaluate(
    () =>
      document.documentElement.scrollWidth > window.innerWidth + 1 ||
      document.body.scrollWidth > window.innerWidth + 1,
  );
  expect(hasOverflow).toBe(false);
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
