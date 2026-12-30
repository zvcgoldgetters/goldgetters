import { getSiteUrl } from '@/lib/site-url';
// @vitest-environment node
import { describe, expect, it } from 'vitest';
import {
  buildDefaultMetadata,
  buildManifestConfig,
  buildPageAlternates,
  buildPageMetadata,
  buildRobotsConfig,
  buildSitemapEntries,
  NEWS_RSS_FEED_PATH,
  NEWS_RSS_FEED_TITLE,
  PUBLIC_STATIC_ROUTES,
} from './metadata';

describe('seo helpers', () => {
  it('resolves site URL from NEXT_PUBLIC_SITE_URL and falls back safely', () => {
    expect(
      getSiteUrl({
        ['NODE_ENV']: 'production',
        ['NEXT_PUBLIC_SITE_URL']: 'https://goldgetters.be',
      }).toString(),
    ).toBe('https://goldgetters.be/');
    expect(getSiteUrl({ ['NODE_ENV']: 'production' }).toString()).toBe(
      'https://goldgetters.be/',
    );
  });

  it('builds default and per-page metadata with canonical and Open Graph fields', () => {
    const defaults = buildDefaultMetadata({
      ['NODE_ENV']: 'production',
      ['NEXT_PUBLIC_SITE_URL']: 'https://goldgetters.be',
    });
    expect(defaults.metadataBase?.toString()).toBe('https://goldgetters.be/');
    expect(defaults.alternates?.canonical).toBe('/');
    expect(defaults.alternates?.types?.['application/rss+xml']).toEqual([
      { url: NEWS_RSS_FEED_PATH, title: NEWS_RSS_FEED_TITLE },
    ]);
    expect(defaults.openGraph).toMatchObject({
      type: 'website',
      locale: 'nl_BE',
      siteName: 'ZVC Goldgetters',
      url: '/',
    });

    const page = buildPageMetadata({ title: 'Nieuws', path: '/nieuws' });
    expect(page.title).toBe('Nieuws');
    expect(page.alternates?.canonical).toBe('/nieuws');
    expect(page.alternates?.types?.['application/rss+xml']).toEqual([
      { url: NEWS_RSS_FEED_PATH, title: NEWS_RSS_FEED_TITLE },
    ]);
    expect(buildPageAlternates('/nieuws/test')).toEqual({
      canonical: '/nieuws/test',
      types: {
        ['application/rss+xml']: [
          { url: NEWS_RSS_FEED_PATH, title: NEWS_RSS_FEED_TITLE },
        ],
      },
    });
    expect(page.openGraph).toMatchObject({
      title: 'Nieuws | ZVC Goldgetters',
      url: '/nieuws',
    });
  });

  it('builds robots.txt disallowing admin and api and linking sitemap', () => {
    const robots = buildRobotsConfig({
      ['NODE_ENV']: 'production',
      ['NEXT_PUBLIC_SITE_URL']: 'https://goldgetters.be',
    });
    expect(robots.sitemap).toBe('https://goldgetters.be/sitemap.xml');
    expect(robots.rules).toEqual([
      {
        userAgent: '*',
        allow: '/',
        disallow: ['/admin', '/admin/', '/api', '/api/'],
      },
    ]);
  });

  it('builds sitemap entries for static routes and published news slugs', () => {
    const entries = buildSitemapEntries(
      [
        { slug: 'season-kickoff', updatedAt: '2026-01-10T12:00:00.000Z' },
        { slug: '   ', updatedAt: '2026-01-10T12:00:00.000Z' },
        { slug: null, updatedAt: null },
      ],
      {
        ['NODE_ENV']: 'production',
        ['NEXT_PUBLIC_SITE_URL']: 'https://goldgetters.be',
      },
    );
    expect(entries).toHaveLength(PUBLIC_STATIC_ROUTES.length + 1);
    expect(entries.some((entry) => entry.url.includes('/rss.xml'))).toBe(false);
    expect(entries[0]).toMatchObject({
      url: 'https://goldgetters.be/',
      priority: 1,
    });
    expect(entries[entries.length - 1]).toMatchObject({
      url: 'https://goldgetters.be/nieuws/season-kickoff',
      lastModified: new Date('2026-01-10T12:00:00.000Z'),
    });
  });

  it('builds a web app manifest with 192x192 and 512x512 PNG icons', () => {
    const manifest = buildManifestConfig();
    expect(manifest.name).toBe('ZVC Goldgetters');
    expect(manifest.short_name).toBe('Goldgetters');
    expect(manifest.start_url).toBe('/');
    expect(manifest.icons).toEqual([
      {
        src: '/icons/icon-192.png',
        sizes: '192x192',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/icons/icon-512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/icons/icon-512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
    ]);
  });
});
