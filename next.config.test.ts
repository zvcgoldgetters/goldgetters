import { describe, expect, it } from 'vitest';
import nextConfig from './next.config';

describe('legacy route redirects', () => {
  it('preserves the approved team and RSS entry URLs permanently', async () => {
    const redirects = await nextConfig.redirects?.();

    expect(redirects).toEqual(
      expect.arrayContaining([
        {
          source: '/ploeg',
          destination: '/team',
          permanent: true,
        },
        {
          source: '/drupal/rss.xml',
          destination: '/rss.xml',
          permanent: true,
        },
      ]),
    );
  });

  it('redirects both Drupal calendar feed URLs to the public iCal feed', async () => {
    const redirects = await nextConfig.redirects?.();

    expect(redirects).toEqual(
      expect.arrayContaining([
        {
          source: '/ical/wedstrijden.ics',
          destination: '/wedstrijden/kalender.ics',
          permanent: true,
        },
        {
          source: '/calendar/ical/calendar.ics',
          destination: '/wedstrijden/kalender.ics',
          permanent: true,
        },
      ]),
    );
  });

  it('redirects the old news archive to the current news listing', async () => {
    const redirects = await nextConfig.redirects?.();

    expect(redirects).toContainEqual({
      source: '/nieuwsarchief',
      destination: '/nieuws',
      permanent: true,
    });
  });

  it('redirects the Drupal query-string news archive to the current news listing', async () => {
    const redirects = await nextConfig.redirects?.();

    expect(redirects).toContainEqual({
      source: '/drupal',
      destination: '/nieuws',
      permanent: true,
      has: [{ type: 'query', key: 'q', value: 'nieuwsarchief' }],
    });
  });
});
