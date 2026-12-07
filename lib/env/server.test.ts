import { describe, expect, it } from 'vitest';
import {
  resolveExplicitPayloadServerUrl,
  resolvePayloadCsrfOrigins,
  resolvePayloadServerUrl,
} from './server';

function makeEnv(entries: readonly [string, string][]): NodeJS.ProcessEnv {
  return Object.fromEntries(entries) as NodeJS.ProcessEnv;
}

describe('resolveExplicitPayloadServerUrl', () => {
  it('returns normalized PAYLOAD_SERVER_URL or NEXT_PUBLIC_SITE_URL when set, else empty string', () => {
    expect(
      resolveExplicitPayloadServerUrl(
        makeEnv([
          ['NODE_ENV', 'production'],
          ['PAYLOAD_SERVER_URL', 'https://staging.goldgetters.be/admin/'],
          ['NEXT_PUBLIC_SITE_URL', 'https://goldgetters.be'],
        ]),
      ),
    ).toBe('https://staging.goldgetters.be');

    expect(
      resolveExplicitPayloadServerUrl(
        makeEnv([
          ['NODE_ENV', 'production'],
          ['NEXT_PUBLIC_SITE_URL', 'https://www.goldgetters.be/news'],
        ]),
      ),
    ).toBe('https://www.goldgetters.be');

    expect(
      resolveExplicitPayloadServerUrl(
        makeEnv([
          ['NODE_ENV', 'production'],
          ['VERCEL_URL', 'goldgetters-123.vercel.app'],
          ['CF_PAGES_URL', 'https://abc123.goldgetters.pages.dev'],
        ]),
      ),
    ).toBe('');
  });
});

describe('resolvePayloadServerUrl', () => {
  it('prefers explicit PAYLOAD_SERVER_URL and normalizes to its origin', () => {
    expect(
      resolvePayloadServerUrl(
        makeEnv([
          ['NODE_ENV', 'production'],
          ['PAYLOAD_SERVER_URL', 'https://staging.goldgetters.be/admin/'],
          ['NEXT_PUBLIC_SITE_URL', 'https://goldgetters.be'],
        ]),
      ),
    ).toBe('https://staging.goldgetters.be');
  });

  it('falls back to NEXT_PUBLIC_SITE_URL when PAYLOAD_SERVER_URL is unset', () => {
    expect(
      resolvePayloadServerUrl(
        makeEnv([
          ['NEXT_PUBLIC_SITE_URL', 'https://www.goldgetters.be/news'],
          ['NODE_ENV', 'production'],
        ]),
      ),
    ).toBe('https://www.goldgetters.be');
  });

  it('defaults to the production HTTPS domain in production and localhost otherwise', () => {
    expect(resolvePayloadServerUrl(makeEnv([['NODE_ENV', 'production']]))).toBe(
      'https://goldgetters.be',
    );
    expect(
      resolvePayloadServerUrl(makeEnv([['NODE_ENV', 'development']])),
    ).toBe('http://localhost:3000');
    expect(resolvePayloadServerUrl(makeEnv([['NODE_ENV', 'test']]))).toBe(
      'http://localhost:3000',
    );
  });
});

describe('resolvePayloadCsrfOrigins', () => {
  it('includes serverURL and PAYLOAD_CSRF_ORIGINS without duplicates', () => {
    expect(
      resolvePayloadCsrfOrigins(
        makeEnv([
          ['NODE_ENV', 'production'],
          ['PAYLOAD_SERVER_URL', 'https://goldgetters.be'],
          [
            'PAYLOAD_CSRF_ORIGINS',
            'https://goldgetters.be, https://www.goldgetters.be, https://staging.goldgetters.be/admin',
          ],
        ]),
      ),
    ).toEqual([
      'https://goldgetters.be',
      'https://www.goldgetters.be',
      'https://staging.goldgetters.be',
    ]);
  });

  it('returns an empty list when no explicit site URL or CSRF origins are configured', () => {
    expect(
      resolvePayloadCsrfOrigins(
        makeEnv([
          ['NODE_ENV', 'production'],
          ['VERCEL_ENV', 'preview'],
          ['VERCEL_URL', 'goldgetters-123.vercel.app'],
          ['CF_PAGES_URL', 'https://abc123.goldgetters.pages.dev'],
        ]),
      ),
    ).toEqual([]);
  });
});
