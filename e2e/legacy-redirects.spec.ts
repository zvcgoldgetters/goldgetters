import {
  expect,
  test,
  type APIRequestContext,
  type APIResponse,
} from '@playwright/test';

const OK = 200;
const PERMANENT_REDIRECT = 308;
const TEMPORARY_REDIRECT = 307;
const NOT_FOUND = 404;
const CALENDAR_FEED = '/wedstrijden/kalender.ics';
const RSS_FEED = '/rss.xml';

const LEGACY_PAGE_REDIRECTS = [
  ['/ploeg', '/team'],
  ['/drupal/ploeg', '/team'],
  ['/drupal', '/'],
  ['/drupal/nieuws', '/nieuws'],
  ['/nieuwsarchief', '/nieuws'],
  ['/drupal/nieuwsarchief', '/nieuws'],
  ['/drupal/fotos', '/fotos'],
  ['/drupal/contact', '/contact'],
  ['/drupal/contact/algemeen', '/contact'],
  ['/drupal/wedstrijden', '/wedstrijden'],
  ['/statistieken/tegenstanders', '/statistieken/all#tegenstanders'],
  ['/drupal/statistieken/tegenstanders', '/statistieken/all#tegenstanders'],
  ['/calendar/month', '/wedstrijden'],
  ['/calendar/week', '/wedstrijden'],
  ['/calendar/day', '/wedstrijden'],
  ['/calendar/year', '/wedstrijden'],
  ['/drupal/calendar/month', '/wedstrijden'],
  ['/drupal/calendar/week', '/wedstrijden'],
  ['/drupal/calendar/day', '/wedstrijden'],
  ['/drupal/calendar/year', '/wedstrijden'],
] as const;

const LEGACY_CALENDAR_ALIASES = [
  '/ical/wedstrijden.ics',
  '/calendar/ical/calendar.ics',
  '/r/ical/calendar.ics',
  '/drupal/r/ical/calendar.ics',
  '/drupal/ical/wedstrijden.ics',
] as const;

const LEGACY_RSVP_PATHS = [
  '/rsvp',
  '/drupal/rsvp',
  '/rsvp/invite/placeholder-no-token',
  '/drupal/rsvp/invite/placeholder-no-token',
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

test('the legacy Drupal RSS URL redirects to the public RSS feed', async ({
  request,
}) => {
  const response = await requestRedirect(request, '/drupal/rss.xml', RSS_FEED);
  expect(response.headers()['content-type']).toMatch(
    /^application\/rss\+xml\b/,
  );

  const body = await response.text();
  expect(body).toContain('<rss version="2.0"');
  expect(body).toContain('<channel>');
  expect(body).toContain('<title>ZVC Goldgetters – Nieuws</title>');
  expect(body).toMatch(
    /<atom:link href="https?:\/\/[^"]+\/rss\.xml" rel="self" type="application\/rss\+xml"\/>/,
  );
  expect(body).toMatch(/<link>https?:\/\/[^<]+\/nieuws<\/link>/);
  expect(body).toContain('</channel></rss>');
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

['unknown', 'unknown-route'].forEach((unknownQuery) => {
  test(`unmapped Drupal query route /drupal?q=${unknownQuery} returns 404`, async ({
    request,
  }) => {
    const response = await request.get(`/drupal?q=${unknownQuery}`, {
      maxRedirects: 0,
    });
    expect(response.status()).toBe(NOT_FOUND);
  });
});

LEGACY_RSVP_PATHS.forEach((rsvpPath) => {
  test(`legacy RSVP path ${rsvpPath} returns 404 with no redirect`, async ({
    request,
  }) => {
    const response = await request.get(rsvpPath, { maxRedirects: 0 });
    expect(response.status()).toBe(NOT_FOUND);
    expect(response.headers().location).toBeUndefined();
  });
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

// The resolver's unit tests cover all four public statuses; this E2E case verifies
// the real route's database mapping and redirect response with one active fixture.
test('a mapped Drupal player UID redirects to its public team detail route', async ({
  request,
  page,
}) => {
  const redirect = await request.get('/drupal/user/920000001', {
    maxRedirects: 0,
  });
  expect(redirect.status()).toBe(PERMANENT_REDIRECT);

  const location = new URL(redirect.headers().location, redirect.url());
  expect(location.origin).toBe(new URL(redirect.url()).origin);
  expect(location.pathname).toMatch(/^\/team\/\d+$/);
  expect(location.search).toBe('');
  expect(location.hash).toBe('');

  await page.goto(location.pathname);
  await expect(
    page.getByRole('heading', {
      name: 'Synthetic Legacy Redirect Player',
      level: 1,
    }),
  ).toBeVisible();

  const responseBody = await redirect.text();
  expect(responseBody).not.toContain('Synthetic Legacy Redirect Player');
  expect(responseBody).not.toContain('licenseStatus');
  expect(responseBody).not.toContain('2000-01-02');
});

['929999999', 'not-a-number'].forEach((uid) => {
  test(`unknown or malformed Drupal player UID ${uid} falls back to the team route`, async ({
    request,
  }) => {
    const redirect = await request.get(`/drupal/user/${uid}`, {
      maxRedirects: 0,
    });
    expect(redirect.status()).toBe(TEMPORARY_REDIRECT);
    const location = new URL(redirect.headers().location, redirect.url());
    expect(location.origin).toBe(new URL(redirect.url()).origin);
    expect(location.pathname).toBe('/team');

    const responseBody = await redirect.text();
    expect(responseBody).not.toContain('Synthetic Legacy Redirect Player');
    expect(responseBody).not.toContain('licenseStatus');
    expect(responseBody).not.toContain('2000-01-02');
  });
});

LEGACY_CALENDAR_ALIASES.forEach((alias) => {
  test(`${alias} redirects directly to the iCal feed`, async ({ request }) => {
    const feed = await requestRedirect(request, alias, CALENDAR_FEED);
    await readCalendarEventIds(feed);
  });
});
