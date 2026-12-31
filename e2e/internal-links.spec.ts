import { expect, test } from './fixtures';

const PUBLIC_ENTRY_ROUTES = [
  '/',
  '/nieuws',
  '/nieuws/pagina/2',
  '/nieuws/paginatiebericht-01',
  '/team',
  '/wedstrijden',
  '/fotos',
  '/fotos/pagina/2',
  '/statistieken',
  '/contact',
] as const;

const OK_STATUS = 200;
const BROKEN_LINK_STATUS = 400;
const MIN_INTERNAL_LINKS = 20;
const LINK_SCAN_TIMEOUT_MS = 90_000;

test('public routes and paginated listings do not expose broken same-origin links', async ({
  page,
  request,
}) => {
  test.setTimeout(LINK_SCAN_TIMEOUT_MS);
  const discoveredTargets = await Promise.all(
    PUBLIC_ENTRY_ROUTES.map(async (route) => {
      const routePage = await page.context().newPage();
      try {
        const response = await routePage.goto(route, {
          waitUntil: 'domcontentloaded',
        });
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
          if (target.origin !== origin) {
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
