import type { News } from '@/payload-types';
import { unstable_cache } from 'next/cache';
import { getPayload, type Payload } from 'payload';
import {
  adaptRichText,
  createExcerpt,
  estimateReadingTimeMinutes,
  plainTextFromRichText,
} from '@/lib/content-formatting';
import { normalizePublicImage } from '@/payload/media-formatting';
import { withTransientRetry } from '@/lib/retry';
import { NEWS_CACHE_TAG } from '@/payload/collections/revalidation';
import { getRequestPayloadConfig } from '@/payload/config/requestPayloadConfig';

const WORDS_PER_MINUTE = 200;
const MAX_RELATED_EXCERPT = 130;

export type PublicNewsRelatedSummary = {
  id: string;
  title: string;
  slug: string;
  publishedAt: string | null;
  excerpt: string;
};

export type PublicNewsArticle = {
  id: string;
  title: string;
  slug: string;
  publishedAt: string | null;
  authorName: string | null;
  readingTimeMinutes: number;
  image: { src: string; alt: string } | null;
  body: News['body'];
};

const NEWS_SLUG_PAGE_SIZE = 100;

function readAuthorDisplayName(author: News['author']): string | null {
  if (author === null || author === undefined || typeof author === 'number') {
    return null;
  }
  const displayName = author.displayName?.trim();
  return displayName || null;
}

async function findPublishedNewsBySlugDirect(
  normalizedSlug: string,
  payload?: Pick<Payload, 'find'>,
): Promise<PublicNewsArticle | null> {
  const client =
    payload ?? (await getPayload({ config: await getRequestPayloadConfig() }));
  const result = await withTransientRetry(() =>
    client.find({
      collection: 'news',
      draft: false,
      where: {
        and: [
          { slug: { equals: normalizedSlug } },
          { _status: { equals: 'published' } },
        ],
      },
      select: {
        id: true,
        title: true,
        slug: true,
        publishedAt: true,
        author: true,
        image: true,
        body: true,
      },
      limit: 1,
      depth: 1,
      overrideAccess: true,
    }),
  );

  const doc = result.docs.at(0);

  if (!doc || typeof doc.title !== 'string' || typeof doc.slug !== 'string') {
    return null;
  }

  return {
    id:
      typeof doc.id === 'string' || typeof doc.id === 'number'
        ? String(doc.id)
        : '',
    title: doc.title,
    slug: doc.slug,
    publishedAt: typeof doc.publishedAt === 'string' ? doc.publishedAt : null,
    authorName: readAuthorDisplayName(doc.author),
    readingTimeMinutes: estimateReadingTimeMinutes(
      plainTextFromRichText(adaptRichText(doc.body)),
      WORDS_PER_MINUTE,
    ),
    image: normalizePublicImage(doc.image, doc.title),
    body: doc.body ?? null,
  };
}

async function findRelatedPublishedNewsDirect(
  excludeSlug: string,
  payload?: Pick<Payload, 'find'>,
): Promise<PublicNewsRelatedSummary[]> {
  const client =
    payload ?? (await getPayload({ config: await getRequestPayloadConfig() }));
  const result = await withTransientRetry(() =>
    client.find({
      collection: 'news',
      draft: false,
      where: {
        and: [
          // eslint-disable-next-line @typescript-eslint/naming-convention
          { slug: { not_equals: excludeSlug } },
          { _status: { equals: 'published' } },
        ],
      },
      select: {
        id: true,
        title: true,
        slug: true,
        publishedAt: true,
        body: true,
      },
      sort: ['-publishedAt', '-id'],
      limit: 2,
      depth: 0,
      overrideAccess: true,
    }),
  );

  return result.docs.flatMap((doc) => {
    if (typeof doc.title !== 'string' || typeof doc.slug !== 'string') {
      return [];
    }
    return [
      {
        id: String(doc.id),
        title: doc.title,
        slug: doc.slug,
        publishedAt:
          typeof doc.publishedAt === 'string' ? doc.publishedAt : null,
        excerpt: createExcerpt(
          plainTextFromRichText(adaptRichText(doc.body))
            .replace(/\s+/g, ' ')
            .trim(),
          MAX_RELATED_EXCERPT,
        ),
      },
    ];
  });
}

const getCachedPublishedNewsBySlug = unstable_cache(
  async (normalizedSlug: string): Promise<PublicNewsArticle | null> =>
    findPublishedNewsBySlugDirect(normalizedSlug),
  ['published-news-article'],
  {
    tags: [NEWS_CACHE_TAG],
    revalidate: 3600,
  },
);

const getCachedRelatedPublishedNews = unstable_cache(
  async (excludeSlug: string): Promise<PublicNewsRelatedSummary[]> =>
    findRelatedPublishedNewsDirect(excludeSlug),
  ['published-news-related'],
  {
    tags: [NEWS_CACHE_TAG],
    revalidate: 3600,
  },
);

export async function findPublishedNewsBySlug(
  slug: string,
  payload?: Pick<Payload, 'find'>,
): Promise<PublicNewsArticle | null> {
  const normalizedSlug = slug.trim();
  if (!normalizedSlug) {
    return null;
  }

  return payload !== undefined
    ? findPublishedNewsBySlugDirect(normalizedSlug, payload)
    : getCachedPublishedNewsBySlug(normalizedSlug);
}

export async function findRelatedPublishedNews(
  excludeSlug: string,
  payload?: Pick<Payload, 'find'>,
): Promise<PublicNewsRelatedSummary[]> {
  const normalizedSlug = excludeSlug.trim();
  if (!normalizedSlug) {
    return [];
  }

  return payload !== undefined
    ? findRelatedPublishedNewsDirect(normalizedSlug, payload)
    : getCachedRelatedPublishedNews(normalizedSlug);
}

/** Return published article slugs for static generation of their detail routes. */
export async function listPublishedNewsSlugs(
  payload?: Pick<Payload, 'find'>,
): Promise<string[]> {
  const client =
    payload ?? (await getPayload({ config: await getRequestPayloadConfig() }));
  const loadPage = async (page: number): Promise<string[]> => {
    const result = await withTransientRetry(() =>
      client.find({
        collection: 'news',
        draft: false,
        limit: NEWS_SLUG_PAGE_SIZE,
        page,
        select: { slug: true },
        depth: 0,
        overrideAccess: true,
        where: { _status: { equals: 'published' } },
      }),
    );

    const slugs = result.docs.flatMap((doc) =>
      typeof doc.slug === 'string' && doc.slug.trim() !== '' ? [doc.slug] : [],
    );

    if (page >= result.totalPages || result.docs.length === 0) {
      return slugs;
    }
    return [...slugs, ...(await loadPage(page + 1))];
  };

  return loadPage(1);
}
