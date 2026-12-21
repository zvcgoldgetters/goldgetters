import { unstable_cache } from 'next/cache';
import { getPayload, type Payload } from 'payload';
import { withTransientRetry } from '@/lib/retry';
import { NEWS_CACHE_TAG } from '@/payload/collections/revalidation';

const PREFERRED_IMAGE_SIZES = ['w1600', 'w960', 'w480'] as const;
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
  body: unknown;
};

const NEWS_SLUG_PAGE_SIZE = 100;

function readAuthorDisplayName(author: unknown): string | null {
  if (!author || typeof author !== 'object') {
    return null;
  }
  const displayName = (author as { displayName?: unknown }).displayName;
  return typeof displayName === 'string' && displayName.trim() !== ''
    ? displayName.trim()
    : null;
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
  return children.map(plainTextFromRichText).join(' ');
}

function estimateReadingTimeMinutes(body: unknown): number {
  const words = plainTextFromRichText(body)
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;
  return Math.max(1, Math.ceil(words / WORDS_PER_MINUTE));
}

function createExcerpt(body: unknown): string {
  const text = plainTextFromRichText(body).replace(/\s+/g, ' ').trim();
  if (text.length <= MAX_RELATED_EXCERPT) {
    return text;
  }
  const slice = text.slice(0, MAX_RELATED_EXCERPT - 1);
  const boundary = slice.lastIndexOf(' ');
  return `${(boundary > 80 ? slice.slice(0, boundary) : slice).trimEnd()}…`;
}

function normalizeImage(
  value: unknown,
  title: string,
): { src: string; alt: string } | null {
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
  const matched = PREFERRED_IMAGE_SIZES.map((key) => sizes[key]).find(
    (candidate): candidate is Record<string, unknown> => {
      if (typeof candidate !== 'object' || candidate === null) {
        return false;
      }
      const candidateFilename = (candidate as Record<string, unknown>).filename;
      return (
        typeof candidateFilename === 'string' && candidateFilename.length > 0
      );
    },
  );
  if (!matched) {
    return null;
  }
  const filename = matched.filename as string;
  const alt =
    typeof media.alt === 'string' && media.alt.trim().length > 0
      ? media.alt.trim()
      : title;
  return {
    src: `/api/media/file/${encodeURIComponent(filename)}`,
    alt,
  };
}

async function findPublishedNewsBySlugDirect(
  normalizedSlug: string,
  payload?: Pick<Payload, 'find'>,
): Promise<PublicNewsArticle | null> {
  const client =
    payload ??
    (await getPayload({ config: (await import('@/payload.config')).default }));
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

  const doc = result.docs.at(0) as
    | {
        id?: unknown;
        title?: unknown;
        slug?: unknown;
        publishedAt?: unknown;
        author?: unknown;
        image?: unknown;
        body?: unknown;
      }
    | undefined;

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
    readingTimeMinutes: estimateReadingTimeMinutes(doc.body),
    image: normalizeImage(doc.image, doc.title),
    body: doc.body ?? null,
  };
}

async function findRelatedPublishedNewsDirect(
  excludeSlug: string,
  payload?: Pick<Payload, 'find'>,
): Promise<PublicNewsRelatedSummary[]> {
  const client =
    payload ??
    (await getPayload({ config: (await import('@/payload.config')).default }));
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
        excerpt: createExcerpt(doc.body),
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
    payload ??
    (await getPayload({ config: (await import('@/payload.config')).default }));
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
