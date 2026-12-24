import { describe, expect, it } from 'vitest';
import nextConfig from './next.config';

describe('legacy calendar redirects', () => {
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
});
