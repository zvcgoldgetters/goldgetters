import { unstable_cache } from 'next/cache';
import { getPayload, type Payload } from 'payload';
import { parsePositivePageParam } from '@/lib/pagination';
import { withTransientRetry } from '@/lib/retry';
import { NEWS_CACHE_TAG } from '@/payload/collections/revalidation';

export const PUBLIC_NEWS_PAGE_SIZE = 12;
const MAX_EXCERPT_LENGTH = 150;
const WORD_BOUNDARY_THRESHOLD = 0.65;
const WORDS_PER_MINUTE = 200;
const PREFERRED_IMAGE_SIZES = ['w960', 'w480', 'w1600'] as const;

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

function normalizePublishedAt(value: unknown): string | null {
  if (typeof value === 'string') {
    return value;
  }
  if (value instanceof Date) {
    return value.toISOString();
  }
  return null;
}

function plainTextFromRichText(value: unknown): string {
  if (typeof value === 'string') {
    return value;
  }
  if (Array.isArray(value)) {
    return value.map(plainTextFromRichText).join(' ');
  }
  if (typeof value !== 'object' || value === null) {
    return '';
  }

  const node = value as Record<string, unknown>;
  if (typeof node.text === 'string') {
    return node.text;
  }

  const children = Array.isArray(node.children)
    ? node.children
    : [node.root].filter((child) => child !== undefined);
  const isBlockNode = [
    'root',
    'paragraph',
    'heading',
    'list',
    'listitem',
    'quote',
  ].includes(String(node.type));
  const separator = isBlockNode ? ' ' : '';
  return children.map(plainTextFromRichText).join(separator);
}

function estimateReadingTimeMinutes(text: string): number {
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.ceil(words / WORDS_PER_MINUTE));
}

function createExcerpt(
  text: string,
  maximumLength = MAX_EXCERPT_LENGTH,
): string {
  if (text.length <= maximumLength) {
    return text;
  }

  const cutAt = maximumLength - 1;
  const wordBoundary = text.lastIndexOf(' ', cutAt);
  const excerpt = text.slice(
    0,
    wordBoundary > maximumLength * WORD_BOUNDARY_THRESHOLD
      ? wordBoundary
      : cutAt,
  );
  return `${excerpt.trimEnd()}…`;
}

function normalizeImage(value: unknown, title: string) {
  if (typeof value !== 'object' || value === null) {
    return null;
  }

  const media = value as Record<string, unknown>;
  if (
    typeof media.mimeType !== 'string' ||
    !media.mimeType.toLowerCase().startsWith('image/') ||
    typeof media.sizes !== 'object' ||
    media.sizes === null
  ) {
    return null;
  }

  const sizes = media.sizes as Record<string, unknown>;
  const variant = PREFERRED_IMAGE_SIZES.map((size) => sizes[size]).find(
    (candidate) => {
      if (typeof candidate !== 'object' || candidate === null) {
        return false;
      }
      const candidateFilename = (candidate as Record<string, unknown>).filename;
      return (
        typeof candidateFilename === 'string' && candidateFilename.length > 0
      );
    },
  );
  if (typeof variant !== 'object' || variant === null) {
    return null;
  }

  const filename = (variant as Record<string, unknown>).filename;
  if (typeof filename !== 'string' || filename.length === 0) {
    return null;
  }
  const alt = typeof media.alt === 'string' ? media.alt.trim() : '';
  return {
    src: `/api/media/file/${encodeURIComponent(filename)}`,
    alt: alt || title,
  };
}

type RawNewsPage = {
  docs: {
    id: number | string;
    title?: unknown;
    slug?: unknown;
    publishedAt?: unknown;
    body?: unknown;
    image?: unknown;
  }[];
  totalPages: number;
  totalDocs?: number;
};

async function findPublishedNewsPageDirect(
  page: number,
  payload?: Pick<Payload, 'find'>,
): Promise<RawNewsPage> {
  const client =
    payload ??
    (await getPayload({ config: (await import('@/payload.config')).default }));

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

    const bodyText = plainTextFromRichText(doc.body)
      .replace(/\s+/g, ' ')
      .trim();

    return [
      {
        id: String(doc.id),
        title: doc.title,
        slug: doc.slug,
        publishedAt: normalizePublishedAt(doc.publishedAt),
        excerpt: createExcerpt(bodyText),
        readingTimeMinutes: estimateReadingTimeMinutes(bodyText),
        image: normalizeImage(doc.image, doc.title),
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
