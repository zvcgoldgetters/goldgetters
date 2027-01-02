import type { News } from '@/payload-types';
import { unstable_cache } from 'next/cache';
import { getPayload, type Payload } from 'payload';
import {
  adaptRichText,
  createExcerpt,
  estimateReadingTimeMinutes,
  plainTextFromRichText,
} from '@/lib/content-formatting';
import { normalizeDateValue } from '@/lib/date-formatting';
import { normalizePublicImage } from '@/payload/media-formatting';
import { parsePositivePageParam } from '@/lib/pagination';
import { withTransientRetry } from '@/lib/retry';
import { NEWS_CACHE_TAG } from '@/payload/collections/revalidation';
import { getRequestPayloadConfig } from '@/payload/config/requestPayloadConfig';

export const PUBLIC_NEWS_PAGE_SIZE = 12;
export type PublicNewsSummary = {
  id: string;
  title: string;
  slug: string;
  publishedAt: string | null;
  excerpt: string;
  readingTimeMinutes: number;
  image: { src: string; alt: string } | null;
};

export type PublicNewsListing = {
  articles: PublicNewsSummary[];
  currentPage: number;
  totalPages: number;
  totalArticles: number;
};

export const parseNewsPage = parsePositivePageParam;

type RawNewsPage = {
  docs: Pick<
    News,
    'id' | 'title' | 'slug' | 'publishedAt' | 'body' | 'image'
  >[];
  totalPages: number;
  totalDocs?: number;
};

async function findPublishedNewsPageDirect(
  page: number,
  payload?: Pick<Payload, 'find'>,
): Promise<RawNewsPage> {
  const client =
    payload ?? (await getPayload({ config: await getRequestPayloadConfig() }));

  return withTransientRetry(() =>
    client.find({
      collection: 'news',
      draft: false,
      limit: PUBLIC_NEWS_PAGE_SIZE,
      overrideAccess: true,
      page,
      select: {
        id: true,
        title: true,
        slug: true,
        publishedAt: true,
        body: true,
        image: true,
      },
      depth: 1,
      sort: ['-publishedAt', '-id'],
      where: { _status: { equals: 'published' } },
    }),
  );
}

const getCachedNewsPage = unstable_cache(
  async (page: number): Promise<RawNewsPage> =>
    findPublishedNewsPageDirect(page),
  ['published-news-page'],
  {
    tags: [NEWS_CACHE_TAG],
    revalidate: 3600,
  },
);

/** Return one bounded page of public fields from published news. */
export async function listPublishedNews(
  requestedPage: number,
  payload?: Pick<Payload, 'find'>,
): Promise<PublicNewsListing> {
  const safeRequestedPage =
    Number.isSafeInteger(requestedPage) && requestedPage > 0
      ? requestedPage
      : 1;
  const findPage = (page: number) =>
    payload !== undefined
      ? findPublishedNewsPageDirect(page, payload)
      : getCachedNewsPage(page);

  // Read page 1 first so even an arbitrarily large query value is clamped
  // before it becomes a database offset or cache key.
  const firstPage = await findPage(1);
  const totalPages =
    Number.isSafeInteger(firstPage.totalPages) && firstPage.totalPages > 0
      ? firstPage.totalPages
      : 1;
  const currentPage = Math.min(safeRequestedPage, totalPages);
  const result = currentPage === 1 ? firstPage : await findPage(currentPage);

  const totalArticles =
    Number.isSafeInteger(firstPage.totalDocs) && (firstPage.totalDocs ?? 0) >= 0
      ? (firstPage.totalDocs ?? 0)
      : result.docs.length;

  const articles = result.docs.flatMap((doc) => {
    if (typeof doc.title !== 'string' || typeof doc.slug !== 'string') {
      return [];
    }

    const bodyText = plainTextFromRichText(adaptRichText(doc.body))
      .replace(/\s+/g, ' ')
      .trim();

    return [
      {
        id: String(doc.id),
        title: doc.title,
        slug: doc.slug,
        publishedAt: normalizeDateValue(doc.publishedAt),
        excerpt: createExcerpt(bodyText),
        readingTimeMinutes: estimateReadingTimeMinutes(bodyText),
        image: normalizePublicImage(doc.image, doc.title),
      },
    ];
  });

  return { articles, currentPage, totalPages, totalArticles };
}

const FIRST_PAGINATED_PAGE = 2;

/** Return static route params for paginated news listing pages (page 2+). */
export async function listPublishedNewsPageParams(
  payload?: Pick<Payload, 'find'>,
): Promise<string[]> {
  try {
    const firstPage = await (payload !== undefined
      ? findPublishedNewsPageDirect(1, payload)
      : getCachedNewsPage(1));
    const totalPages =
      Number.isSafeInteger(firstPage.totalPages) && firstPage.totalPages > 0
        ? firstPage.totalPages
        : 1;
    return Array.from({ length: Math.max(0, totalPages - 1) }, (_, index) =>
      String(index + FIRST_PAGINATED_PAGE),
    );
  } catch {
    return [];
  }
}
