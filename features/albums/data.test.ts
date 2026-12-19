import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ALBUMS_PER_PAGE,
  buildAlbumSlug,
  findPublishedAlbumBySlug,
  findPublishedAlbums,
  formatAlbumDate,
  parseAlbumIdFromSlug,
} from './data';

const { unstableCacheMock } = vi.hoisted(() => ({
  unstableCacheMock: vi.fn(
    (fn: (...args: unknown[]) => Promise<unknown>) => fn,
  ),
}));

vi.mock('next/cache', () => ({
  // eslint-disable-next-line @typescript-eslint/naming-convention
  unstable_cache: unstableCacheMock,
}));

vi.mock('@/payload.config', () => ({
  default: Promise.resolve({}),
}));

const SECOND_PAGE = 2;
const EXPECTED_RETRY_CALLS = 2;

describe('album slug helpers', () => {
  it('builds deterministic slugs and extracts album IDs', () => {
    const slug = buildAlbumSlug(42, 'Galawedstrijd & Café 2026!');
    expect(slug).toBe('galawedstrijd-cafe-2026-42');
    expect(parseAlbumIdFromSlug(slug)).toBe('42');
    expect(parseAlbumIdFromSlug('42')).toBe('42');
    expect(parseAlbumIdFromSlug('invalid')).toBeNull();
  });
});

describe('formatAlbumDate', () => {
  it('formats valid dates for the Belgian Dutch locale', () => {
    expect(formatAlbumDate('2025-03-16T00:00:00.000Z')).toBe('16 maart 2025');
  });

  it('omits empty or invalid dates', () => {
    expect(formatAlbumDate(null)).toBeNull();
    expect(formatAlbumDate('not-a-date')).toBeNull();
  });
});

describe('findPublishedAlbums', () => {
  beforeEach(() => {
    unstableCacheMock.mockClear();
  });

  it('paginates in memory, includes cover image & photo count, and clamps large page values', async () => {
    const docs = Array.from({ length: ALBUMS_PER_PAGE + 1 }, (_, index) => ({
      id: index + 1,
      title: `Album ${index + 1}`,
      eventDate: null,
      photos:
        index === ALBUMS_PER_PAGE
          ? [
              {
                id: 101,
                mimeType: 'image/webp',
                alt: 'Cover photo',
                sizes: { w960: { filename: 'cover-960.webp' } },
              },
            ]
          : [],
    }));
    const find = vi.fn().mockResolvedValue({ docs });

    const result = await findPublishedAlbums(Number.MAX_SAFE_INTEGER, { find });

    expect(find).toHaveBeenCalledWith(
      expect.objectContaining({
        collection: 'albums',
        depth: 1,
        draft: false,
        overrideAccess: true,
        pagination: false,
        sort: ['-eventDate', '-id'],
        where: { _status: { equals: 'published' } },
      }),
    );
    expect(result.page).toBe(SECOND_PAGE);
    expect(result.totalPages).toBe(SECOND_PAGE);
    expect(result.totalAlbums).toBe(ALBUMS_PER_PAGE + 1);
    expect(result.totalPhotos).toBe(1);
    expect(result.hasPrevPage).toBe(true);
    expect(result.hasNextPage).toBe(false);
    expect(result.albums[0]).toEqual({
      id: ALBUMS_PER_PAGE + 1,
      slug: `album-${ALBUMS_PER_PAGE + 1}-${ALBUMS_PER_PAGE + 1}`,
      title: `Album ${ALBUMS_PER_PAGE + 1}`,
      eventDate: null,
      seasonLabel: null,
      photoCount: 1,
      coverImage: {
        src: '/api/media/file/cover-960.webp',
        alt: 'Cover photo',
      },
    });
  });

  it('returns an empty page summary when no albums are published', async () => {
    const find = vi.fn().mockResolvedValue({ docs: [] });

    const result = await findPublishedAlbums(SECOND_PAGE, { find });

    expect(result).toEqual({
      albums: [],
      page: 1,
      totalPages: 0,
      totalAlbums: 0,
      totalPhotos: 0,
      hasPrevPage: false,
      hasNextPage: false,
    });
  });

  it('retries transient query failures via withTransientRetry', async () => {
    const transientError = new Error('fetch failed');
    const find = vi
      .fn()
      .mockRejectedValueOnce(transientError)
      .mockResolvedValueOnce({
        docs: [
          { id: 1, title: 'Recovered album', eventDate: null, photos: [] },
        ],
      });

    const result = await findPublishedAlbums(1, { find });

    expect(find).toHaveBeenCalledTimes(EXPECTED_RETRY_CALLS);
    expect(result.albums[0]?.title).toBe('Recovered album');
  });

  it('loads album detail by slug with normalized photos', async () => {
    const find = vi.fn().mockResolvedValue({
      docs: [
        {
          id: 7,
          title: 'Bekerfinale',
          eventDate: '2026-04-02T00:00:00.000Z',
          photographer: 'Clubfotograaf',
          photos: [
            {
              id: 1,
              mimeType: 'image/webp',
              alt: 'Goal moment',
              sizes: {
                w960: { filename: 'goal-960.webp' },
                w1600: { filename: 'goal-1600.webp' },
              },
            },
          ],
        },
      ],
    });

    const detail = await findPublishedAlbumBySlug('bekerfinale-7', { find });
    expect(detail?.slug).toBe('bekerfinale-7');
    expect(detail?.photographer).toBe('Clubfotograaf');
    expect(detail?.photos).toEqual([
      {
        id: '1',
        src: '/api/media/file/goal-960.webp',
        fullSrc: '/api/media/file/goal-1600.webp',
        alt: 'Goal moment',
      },
    ]);
  });
});
