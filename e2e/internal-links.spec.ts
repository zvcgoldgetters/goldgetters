import { expect, test } from './fixtures';

const PUBLIC_ENTRY_ROUTES = [
  '/',
  '/nieuws',
  '/team',
  '/wedstrijden',
  '/fotos',
  '/statistieken',
] as const;

const PAGINATION_PATH = /^\/(?:nieuws|fotos)\/pagina\//;
const OK_STATUS = 200;
const BROKEN_LINK_STATUS = 400;
const MIN_INTERNAL_LINKS = 1;

test('public entry pages do not expose broken same-origin links', async ({
  page,
  request,
}) => {
  const discoveredTargets = await Promise.all(
    PUBLIC_ENTRY_ROUTES.map(async (route) => {
      const routePage = await page.context().newPage();
      try {
        const response = await routePage.goto(route);
        expect(response?.status(), `public entry route ${route}`).toBe(
          OK_STATUS,
        );
        const origin = new URL(routePage.url()).origin;
        const hrefs = await routePage
          .locator('a[href]')
          .evaluateAll((anchors) =>
            anchors
              .map((anchor) => anchor.getAttribute('href'))
              .filter((href): href is string => typeof href === 'string'),
          );

        return hrefs.flatMap((href) => {
          const target = new URL(href, routePage.url());
          if (
            target.origin !== origin ||
            PAGINATION_PATH.test(target.pathname)
          ) {
            return [];
          }

          return [`${target.pathname}${target.search}`];
        });
      } finally {
        await routePage.close();
      }
    }),
  );

  const targets = discoveredTargets
    .flat()
    .filter(
      (target, index, allTargets) => allTargets.indexOf(target) === index,
    );
  expect(targets.length).toBeGreaterThan(MIN_INTERNAL_LINKS);
  const brokenLinks = (
    await Promise.all(
      targets.map(async (target) => {
        const response = await request.get(target);
        return response.status() >= BROKEN_LINK_STATUS
          ? `${target} returned ${response.status()}`
          : null;
      }),
    )
  ).filter((failure): failure is string => failure !== null);

  expect(brokenLinks).toEqual([]);
});
