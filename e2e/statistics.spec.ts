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
