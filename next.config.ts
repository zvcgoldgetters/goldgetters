import type { NextConfig } from 'next';
import { withPayload } from '@payloadcms/next/withPayload';

const nextConfig: NextConfig = {
  redirects() {
    return [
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
      {
        source: '/admin/login',
        headers: [{ key: 'Referrer-Policy', value: 'no-referrer' }],
      },
      {
        source: '/api/auth/:path*',
        headers: [{ key: 'Referrer-Policy', value: 'no-referrer' }],
      },
    ]);
  },
};

export default withPayload(nextConfig);
