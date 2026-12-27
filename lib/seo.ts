import type { Metadata, MetadataRoute } from 'next';
import { resolvePayloadServerUrl } from './env/server';
import { nl } from './i18n/nl';

const SITE_NAME = 'ZVC Goldgetters';
const LOCALE = 'nl_BE';
const DEFAULT_PRIORITY = 0.8;
const HOME_PRIORITY = 1;
const ARTICLE_PRIORITY = 0.6;
export const NEWS_RSS_FEED_TITLE = 'ZVC Goldgetters – Nieuws';
export const NEWS_RSS_FEED_PATH = '/rss.xml';

export function buildPageAlternates(
  canonical: string,
): NonNullable<Metadata['alternates']> {
  return {
    canonical,
    types: {
      ['application/rss+xml']: [
        {
          url: NEWS_RSS_FEED_PATH,
          title: NEWS_RSS_FEED_TITLE,
        },
      ],
    },
  };
}

export const PUBLIC_STATIC_ROUTES = [
  '/',
  '/nieuws',
  '/team',
  '/wedstrijden',
  '/fotos',
  '/statistieken',
  '/contact',
] as const;

export type SitemapNewsItem = {
  slug?: string | null;
  updatedAt?: string | null;
};

export function getSiteUrl(env: NodeJS.ProcessEnv = process.env): URL {
  return new URL(resolvePayloadServerUrl(env));
}

export function buildDefaultMetadata(
  env: NodeJS.ProcessEnv = process.env,
): Metadata {
  const { title, description } = nl.frontend.metadata;
  return {
    metadataBase: getSiteUrl(env),
    title: {
      default: title,
      template: `%s | ${SITE_NAME}`,
    },
    description,
    alternates: buildPageAlternates('/'),
    openGraph: {
      type: 'website',
      locale: LOCALE,
      siteName: SITE_NAME,
      title,
      description,
      url: '/',
    },
    twitter: {
      card: 'summary',
      title,
      description,
    },
  };
}

export function buildPageMetadata({
  title,
  description = nl.frontend.metadata.description,
  path,
}: {
  title: string;
  description?: string;
  path: string;
}): Metadata {
  return {
    title,
    description,
    alternates: buildPageAlternates(path),
    openGraph: {
      type: 'website',
      locale: LOCALE,
      siteName: SITE_NAME,
      title: `${title} | ${SITE_NAME}`,
      description,
      url: path,
    },
    twitter: {
      card: 'summary',
      title: `${title} | ${SITE_NAME}`,
      description,
    },
  };
}

export function buildManifestConfig(): MetadataRoute.Manifest {
  return {
    name: SITE_NAME,
    ['short_name']: 'Goldgetters',
    description: nl.frontend.metadata.description,
    ['start_url']: '/',
    display: 'standalone',
    ['background_color']: '#ffffff',
    ['theme_color']: '#d4af37',
    icons: [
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
    ],
  };
}

export function buildRobotsConfig(
  env: NodeJS.ProcessEnv = process.env,
): MetadataRoute.Robots {
  const siteUrl = getSiteUrl(env);
  return {
    rules: [
      {
        userAgent: '*',
        allow: '/',
        disallow: ['/admin', '/admin/', '/api', '/api/'],
      },
    ],
    sitemap: new URL('/sitemap.xml', siteUrl).toString(),
  };
}

export function buildSitemapEntries(
  newsItems: readonly SitemapNewsItem[] = [],
  env: NodeJS.ProcessEnv = process.env,
): MetadataRoute.Sitemap {
  const siteUrl = getSiteUrl(env);
  const staticEntries: MetadataRoute.Sitemap = PUBLIC_STATIC_ROUTES.map(
    (route) => ({
      url: new URL(route, siteUrl).toString(),
      changeFrequency:
        route === '/' || route === '/nieuws' || route === '/wedstrijden'
          ? 'weekly'
          : 'monthly',
      priority: route === '/' ? HOME_PRIORITY : DEFAULT_PRIORITY,
    }),
  );

  const newsEntries: MetadataRoute.Sitemap = newsItems.flatMap((item) => {
    const slug = item.slug?.trim();
    if (!slug) {
      return [];
    }
    const lastModified =
      item.updatedAt && Number.isFinite(Date.parse(item.updatedAt))
        ? new Date(item.updatedAt)
        : undefined;
    return [
      {
        url: new URL(`/nieuws/${encodeURIComponent(slug)}`, siteUrl).toString(),
        ...(lastModified ? { lastModified } : {}),
        changeFrequency: 'monthly' as const,
        priority: ARTICLE_PRIORITY,
      },
    ];
  });

  return [...staticEntries, ...newsEntries];
}
