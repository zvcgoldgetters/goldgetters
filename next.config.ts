import type { NextConfig } from 'next';
import { withPayload } from '@payloadcms/next/withPayload';

const nextConfig: NextConfig = {
  // Keep jSquash's conditional package exports intact until OpenNext's
  // workerd bundler resolves their Worker-specific WASM modules.
  serverExternalPackages: [
    '@jsquash/jpeg',
    '@jsquash/png',
    '@jsquash/resize',
    '@jsquash/webp',
  ],
  redirects() {
    return [
      {
        source: '/drupal/rss.xml',
        destination: '/rss.xml',
        permanent: true,
      },
      {
        source: '/drupal',
        destination: '/nieuws',
        permanent: true,
        has: [{ type: 'query', key: 'q', value: 'nieuwsarchief' }],
      },
      {
        source: '/drupal',
        destination: '/',
        permanent: true,
        // Keep unknown Drupal query routes from falling back to the homepage.
        missing: [{ type: 'query', key: 'q' }],
      },
      {
        source: '/drupal/nieuws',
        destination: '/nieuws',
        permanent: true,
      },
      {
        source: '/drupal/nieuwsarchief',
        destination: '/nieuws',
        permanent: true,
      },
      {
        source: '/drupal/fotos',
        destination: '/fotos',
        permanent: true,
      },
      {
        source: '/drupal/contact',
        destination: '/contact',
        permanent: true,
      },
      {
        source: '/drupal/contact/algemeen',
        destination: '/contact',
        permanent: true,
      },
      {
        source: '/drupal/wedstrijden',
        destination: '/wedstrijden',
        permanent: true,
      },
      {
        source: '/statistieken/tegenstanders',
        destination: '/statistieken/all#tegenstanders',
        permanent: true,
      },
      {
        source: '/drupal/statistieken/tegenstanders',
        destination: '/statistieken/all#tegenstanders',
        permanent: true,
      },
      {
        source: '/drupal/ploeg',
        destination: '/team',
        permanent: true,
      },
      {
        source: '/r/ical/calendar.ics',
        destination: '/wedstrijden/kalender.ics',
        permanent: true,
      },
      {
        source: '/drupal/r/ical/calendar.ics',
        destination: '/wedstrijden/kalender.ics',
        permanent: true,
      },
      {
        source: '/drupal/ical/wedstrijden.ics',
        destination: '/wedstrijden/kalender.ics',
        permanent: true,
      },
      {
        source: '/calendar/month',
        destination: '/wedstrijden',
        permanent: true,
      },
      {
        source: '/calendar/week',
        destination: '/wedstrijden',
        permanent: true,
      },
      {
        source: '/calendar/day',
        destination: '/wedstrijden',
        permanent: true,
      },
      {
        source: '/calendar/year',
        destination: '/wedstrijden',
        permanent: true,
      },
      {
        source: '/drupal/calendar/month',
        destination: '/wedstrijden',
        permanent: true,
      },
      {
        source: '/drupal/calendar/week',
        destination: '/wedstrijden',
        permanent: true,
      },
      {
        source: '/drupal/calendar/day',
        destination: '/wedstrijden',
        permanent: true,
      },
      {
        source: '/drupal/calendar/year',
        destination: '/wedstrijden',
        permanent: true,
      },
      {
        source: '/drupal/calendar/ical/calendar.ics',
        destination: '/wedstrijden/kalender.ics',
        permanent: true,
      },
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
      {
        source: '/nieuwsarchief',
        destination: '/nieuws',
        permanent: true,
      },
      {
        source: '/nieuws/pagina/1',
        destination: '/nieuws',
        permanent: true,
      },
      {
        source: '/fotos/pagina/1',
        destination: '/fotos',
        permanent: true,
      },
      {
        source: '/ploeg',
        destination: '/team',
        permanent: true,
      },
    ];
  },
  headers() {
    return Promise.resolve([
      {
        source: '/sw.js',
        headers: [
          {
            key: 'Content-Type',
            value: 'application/javascript; charset=utf-8',
          },
          {
            key: 'Cache-Control',
            value: 'no-cache, no-store, must-revalidate',
          },
          {
            key: 'Service-Worker-Allowed',
            value: '/',
          },
        ],
      },
    ]);
  },
};

export default withPayload(nextConfig);
