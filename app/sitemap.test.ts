// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PUBLIC_STATIC_ROUTES } from '@/features/seo/metadata';
import { listPublishedNewsSlugs } from '@/features/news/data';
import sitemap from './sitemap';

vi.mock('@/features/news/data', () => ({
  listPublishedNewsSlugs: vi.fn(),
}));

describe('app/sitemap.ts', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('includes existing public routes and only published news detail slugs', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'https://goldgetters.be');
    vi.mocked(listPublishedNewsSlugs).mockResolvedValue([
      'wedstrijdverslag',
      'club-update met spatie',
      '',
    ]);

    const entries = await sitemap();

    expect(entries.map((entry) => entry.url)).toEqual([
      ...PUBLIC_STATIC_ROUTES.map((route) =>
        new URL(route, 'https://goldgetters.be').toString(),
      ),
      'https://goldgetters.be/nieuws/wedstrijdverslag',
      'https://goldgetters.be/nieuws/club-update%20met%20spatie',
    ]);
    expect(listPublishedNewsSlugs).toHaveBeenCalledOnce();
  });
});
