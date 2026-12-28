import {
  expect,
  test,
  type APIRequestContext,
  type APIResponse,
} from '@playwright/test';

const OK = 200;
const PERMANENT_REDIRECT = 308;
const NOT_FOUND = 404;
const CALENDAR_FEED = '/wedstrijden/kalender.ics';

const LEGACY_PAGE_REDIRECTS = [
  ['/ploeg', '/team'],
  ['/drupal/rss.xml', '/rss.xml'],
  ['/drupal', '/'],
  ['/drupal/nieuws', '/nieuws'],
  ['/drupal/fotos', '/fotos'],
  ['/drupal/contact', '/contact'],
  ['/drupal/contact/algemeen', '/contact'],
  ['/drupal/wedstrijden', '/wedstrijden'],
] as const;

const LEGACY_CALENDAR_ALIASES = [
  '/ical/wedstrijden.ics',
  '/calendar/ical/calendar.ics',
] as const;

async function requestRedirect(
  request: APIRequestContext,
  source: string,
  destination: string,
) {
  const redirect = await request.get(source, { maxRedirects: 0 });
  expect(redirect.status()).toBe(PERMANENT_REDIRECT);
  expect(new URL(redirect.headers().location, redirect.url()).href).toBe(
    new URL(destination, redirect.url()).href,
  );

  const response = await request.get(destination, { maxRedirects: 0 });
  expect(response.status()).toBe(OK);
  return response;
}

LEGACY_PAGE_REDIRECTS.forEach(([source, destination]) => {
  test(`${source} redirects directly to ${destination}`, async ({
    request,
  }) => {
    await requestRedirect(request, source, destination);
  });
});

async function readCalendarEventIds(response: APIResponse) {
  expect(response.headers()['content-type']).toMatch(/^text\/calendar\b/);
  const body = await response.text();
  expect(body.startsWith('BEGIN:VCALENDAR\r\nVERSION:2.0\r\n')).toBe(true);
  expect(body.endsWith('END:VCALENDAR\r\n')).toBe(true);
  return body.match(/^UID:.*$/gm) ?? [];
}

test('the legacy Drupal news archive query redirects to the news listing', async ({
  request,
}) => {
  const response = await request.get('/drupal?q=nieuwsarchief', {
    maxRedirects: 0,
  });
  expect(response.status()).toBe(PERMANENT_REDIRECT);

  const destination = new URL(response.headers().location, response.url());
  expect(destination.pathname).toBe('/nieuws');
  expect(destination.searchParams.get('q')).toBe('nieuwsarchief');
});

test('unmapped Drupal query routes remain outside the homepage redirect', async ({
  request,
}) => {
  const response = await request.get('/drupal?q=unknown', {
    maxRedirects: 0,
  });
  expect(response.status()).toBe(NOT_FOUND);
});

test('the legacy calendar redirects directly to the season-independent feed', async ({
  request,
}) => {
  const source = '/drupal/calendar/ical/calendar.ics';
  const season = '?season=2025-2026';

  const feed = await requestRedirect(request, source, CALENDAR_FEED);
  const feedWithSeason = await requestRedirect(
    request,
    source + season,
    CALENDAR_FEED + season,
  );

  expect(await readCalendarEventIds(feedWithSeason)).toEqual(
    await readCalendarEventIds(feed),
  );
});

LEGACY_CALENDAR_ALIASES.forEach((alias) => {
  test(`${alias} redirects directly to the iCal feed`, async ({ request }) => {
    const feed = await requestRedirect(request, alias, CALENDAR_FEED);
    await readCalendarEventIds(feed);
  });
});
