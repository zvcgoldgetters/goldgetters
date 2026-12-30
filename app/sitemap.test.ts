// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PUBLIC_STATIC_ROUTES } from '@/features/seo/metadata';
import sitemap from './sitemap';

describe('app/sitemap.ts', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('returns only existing public static routes and omits /nieuws/<slug> until #97', () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'https://goldgetters.be');

    const entries = sitemap();

    expect(entries).toHaveLength(PUBLIC_STATIC_ROUTES.length);
    expect(entries.map((entry) => entry.url)).toEqual(
      PUBLIC_STATIC_ROUTES.map((route) =>
        new URL(route, 'https://goldgetters.be').toString(),
      ),
    );
    expect(entries.some((entry) => /\/nieuws\/[^/]+$/.test(entry.url))).toBe(
      false,
    );
  });
});
