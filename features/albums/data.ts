import { unstable_cache } from 'next/cache';
import { getPayload, type Payload } from 'payload';
import { withTransientRetry } from '@/lib/retry';
import { ALBUMS_CACHE_TAG } from '@/payload/collections/revalidation';
import { getRequestPayloadConfig } from '@/payload/config/requestPayloadConfig';

const PREFERRED_CARD_SIZES = ['w960', 'w480', 'w1600'] as const;
const PREFERRED_FULL_SIZES = ['w1600', 'w960', 'w480'] as const;

export type PublicAlbumPhoto = {
  id: string;
  src: string;
  fullSrc: string;
  alt: string;
};

export type PublicAlbumSummary = {
  id: number | string;
  slug: string;
  title: string;
  eventDate: string | null;
  seasonLabel: string | null;
  photoCount: number;
  coverImage: { src: string; alt: string } | null;
};

export type PublicAlbumDetail = PublicAlbumSummary & {
  photographer: string | null;
  photos: PublicAlbumPhoto[];
};

export type PublishedAlbumPage = {
  albums: PublicAlbumSummary[];
  page: number;
  totalPages: number;
  totalAlbums: number;
  totalPhotos: number;
  hasNextPage: boolean;
  hasPrevPage: boolean;
};

export const ALBUMS_PER_PAGE = 24;

function slugifyAlbumTitle(title: string): string {
  return title
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
}

/** Build a deterministic, collision-free URL slug without requiring a DB column. */
export function buildAlbumSlug(id: number | string, title: string): string {
  const base = slugifyAlbumTitle(title);
  const safeId = String(id).trim();
  return base.length > 0 ? `${base}-${safeId}` : safeId;
}

/** Extract the numeric or string album ID suffix from an album URL slug. */
export function parseAlbumIdFromSlug(slug: string): string | null {
  const trimmed = slug.trim();
  if (trimmed.length === 0) {
    return null;
  }
  const match = /(?:^|-)(\d+)$/.exec(trimmed);
  if (match?.[1]) {
    const parsed = Number(match[1]);
    return Number.isSafeInteger(parsed) && parsed > 0 ? String(parsed) : null;
  }
  return /^\d+$/.test(trimmed) ? trimmed : null;
}

function deriveSeasonLabel(eventDate: string | null): string | null {
  if (!eventDate) {
    return null;
  }
  const date = new Date(eventDate);
  if (!Number.isFinite(date.getTime())) {
    return null;
  }
  const year = date.getUTCFullYear();
  const month = date.getUTCMonth() + 1;
  // Belgian futsal seasons run August–July.
  const startYear = month >= 8 ? year : year - 1;
  return `${startYear}-${startYear + 1}`;
}

function pickVariantUrl(
  media: Record<string, unknown>,
  preferredSizes: readonly string[],
): string | null {
  if (
    typeof media.mimeType !== 'string' ||
    !media.mimeType.toLowerCase().startsWith('image/') ||
    typeof media.sizes !== 'object' ||
    media.sizes === null
  ) {
    return null;
  }

  const sizes = media.sizes as Record<string, unknown>;
  const matched = preferredSizes
    .map((sizeKey) => sizes[sizeKey])
    .find((candidate): candidate is Record<string, unknown> => {
      if (typeof candidate !== 'object' || candidate === null) {
        return false;
      }
      const candidateFilename = (candidate as Record<string, unknown>).filename;
      return (
        typeof candidateFilename === 'string' && candidateFilename.length > 0
      );
    });

  if (!matched) {
    return null;
  }
  const filename = matched.filename as string;
  return `/api/media/file/${encodeURIComponent(filename)}`;
}

export function normalizePhotos(
  rawPhotos: unknown,
  albumTitle: string,
): PublicAlbumPhoto[] {
  if (!Array.isArray(rawPhotos)) {
    return [];
  }

  return rawPhotos.flatMap((entry, index) => {
    if (typeof entry !== 'object' || entry === null) {
      return [];
    }
    const media = entry as Record<string, unknown>;
    const src = pickVariantUrl(media, PREFERRED_CARD_SIZES);
    if (!src) {
      return [];
    }
    const fullSrc = pickVariantUrl(media, PREFERRED_FULL_SIZES) ?? src;
    const alt =
      typeof media.alt === 'string' && media.alt.trim().length > 0
        ? media.alt.trim()
        : `${albumTitle} foto ${index + 1}`;
    const rawId = media.id;
    const photoId =
      typeof rawId === 'string' || typeof rawId === 'number'
        ? String(rawId)
        : String(index);
    return [
      {
        id: photoId,
        src,
        fullSrc,
        alt,
      },
    ];
  });
}

function paginatePublishedAlbums(
  albums: PublicAlbumSummary[],
  requestedPage: number,
): PublishedAlbumPage {
  const totalPages = Math.ceil(albums.length / ALBUMS_PER_PAGE);
  const safeRequestedPage =
    Number.isSafeInteger(requestedPage) && requestedPage > 0
      ? requestedPage
      : 1;
  const page = totalPages === 0 ? 1 : Math.min(safeRequestedPage, totalPages);
  const start = (page - 1) * ALBUMS_PER_PAGE;
  const totalPhotos = albums.reduce((sum, album) => sum + album.photoCount, 0);

  return {
    albums: albums.slice(start, start + ALBUMS_PER_PAGE),
    page,
    totalPages,
    totalAlbums: albums.length,
    totalPhotos,
    hasNextPage: page < totalPages,
    hasPrevPage: page > 1,
  };
}

async function findAllPublishedAlbumsDirect(
  payload?: Pick<Payload, 'find'>,
): Promise<PublicAlbumSummary[]> {
  const client =
    payload ?? (await getPayload({ config: await getRequestPayloadConfig() }));
  const result = await withTransientRetry(() =>
    client.find({
      collection: 'albums',
      depth: 1,
      draft: false,
      overrideAccess: true,
      pagination: false,
      select: {
        eventDate: true,
        title: true,
        photos: true,
      },
      sort: ['-eventDate', '-id'],
      where: {
        _status: { equals: 'published' },
      },
    }),
  );

  return result.docs.flatMap((album) => {
    if (typeof album.title !== 'string') {
      return [];
    }

    const eventDate =
      typeof album.eventDate === 'string' ? album.eventDate : null;
    const rawPhotos = Array.isArray(album.photos) ? album.photos : [];
    const photos = normalizePhotos(rawPhotos, album.title);
    const firstPhoto = photos[0] ?? null;

    return [
      {
        id: album.id,
        slug: buildAlbumSlug(album.id, album.title),
        title: album.title,
        eventDate,
        seasonLabel: deriveSeasonLabel(eventDate),
        photoCount: photos.length > 0 ? photos.length : rawPhotos.length,
        coverImage: firstPhoto
          ? { src: firstPhoto.src, alt: firstPhoto.alt }
          : null,
      },
    ];
  });
}

async function findPublishedAlbumBySlugDirect(
  slug: string,
  payload?: Pick<Payload, 'find'>,
): Promise<PublicAlbumDetail | null> {
  const id = parseAlbumIdFromSlug(slug);
  if (!id) {
    return null;
  }

  const client =
    payload ?? (await getPayload({ config: await getRequestPayloadConfig() }));
  const result = await withTransientRetry(() =>
    client.find({
      collection: 'albums',
      depth: 1,
      draft: false,
      limit: 1,
      overrideAccess: true,
      select: {
        eventDate: true,
        title: true,
        photographer: true,
        photos: true,
      },
      where: {
        and: [{ id: { equals: id } }, { _status: { equals: 'published' } }],
      },
    }),
  );

  const album = result.docs[0];
  if (!album || typeof album.title !== 'string') {
    return null;
  }

  const eventDate =
    typeof album.eventDate === 'string' ? album.eventDate : null;
  const photos = normalizePhotos(album.photos, album.title);
  const firstPhoto = photos[0] ?? null;
  const rawPhotographer: unknown = album.photographer;
  const photographer =
    typeof rawPhotographer === 'string' && rawPhotographer.trim().length > 0
      ? rawPhotographer.trim()
      : null;

  return {
    id: album.id,
    slug: buildAlbumSlug(album.id, album.title),
    title: album.title,
    eventDate,
    seasonLabel: deriveSeasonLabel(eventDate),
    photoCount: photos.length,
    coverImage: firstPhoto
      ? { src: firstPhoto.src, alt: firstPhoto.alt }
      : null,
    photographer,
    photos,
  };
}

const getCachedPublishedAlbums = unstable_cache(
  async (): Promise<PublicAlbumSummary[]> => findAllPublishedAlbumsDirect(),
  ['published-albums'],
  {
    tags: [ALBUMS_CACHE_TAG],
    revalidate: 3600,
  },
);

const getCachedPublishedAlbumBySlug = unstable_cache(
  async (slug: string): Promise<PublicAlbumDetail | null> =>
    findPublishedAlbumBySlugDirect(slug),
  ['published-album-detail'],
  {
    tags: [ALBUMS_CACHE_TAG],
    revalidate: 3600,
  },
);

export async function findPublishedAlbums(
  page = 1,
  payload?: Pick<Payload, 'find'>,
): Promise<PublishedAlbumPage> {
  const allAlbums =
    payload !== undefined
      ? await findAllPublishedAlbumsDirect(payload)
      : await getCachedPublishedAlbums();

  return paginatePublishedAlbums(allAlbums, page);
}

export async function findPublishedAlbumBySlug(
  slug: string,
  payload?: Pick<Payload, 'find'>,
): Promise<PublicAlbumDetail | null> {
  return payload !== undefined
    ? findPublishedAlbumBySlugDirect(slug, payload)
    : getCachedPublishedAlbumBySlug(slug);
}

export async function listPublishedAlbumSlugs(
  payload?: Pick<Payload, 'find'>,
): Promise<{ slug: string }[]> {
  const allAlbums =
    payload !== undefined
      ? await findAllPublishedAlbumsDirect(payload)
      : await getCachedPublishedAlbums();

  return allAlbums.map((album) => ({ slug: album.slug }));
}
