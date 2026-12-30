import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PublishedAlbumPage } from '@/features/albums/data';

const { findPublishedAlbumsMock } = vi.hoisted(() => ({
  findPublishedAlbumsMock: vi.fn(),
}));

vi.mock('@/features/albums/data', () => ({
  findPublishedAlbums: findPublishedAlbumsMock,
}));

vi.mock('@/features/seo/metadata', () => ({
  buildPageMetadata: vi.fn(() => ({ title: 'Fotoalbums' })),
}));

vi.mock('@/features/albums/albums-index', () => ({
  AlbumsIndex: ({ result }: { result: PublishedAlbumPage }) => (
    <div data-album-count={result.albums.length} data-page={result.page} />
  ),
}));

describe('GET /fotos static ISR route', () => {
  beforeEach(() => {
    findPublishedAlbumsMock.mockReset();
  });

  it('loads page 1 statically without searchParams and uses hourly revalidation', async () => {
    findPublishedAlbumsMock.mockResolvedValue({
      albums: [],
      page: 1,
      totalPages: 0,
      totalAlbums: 0,
      totalPhotos: 0,
      hasNextPage: false,
      hasPrevPage: false,
    });
    const { default: FotosPage, revalidate } = await import('./page');

    expect(revalidate).toBe(3600);
    await expect(FotosPage()).resolves.toBeDefined();
    expect(findPublishedAlbumsMock).toHaveBeenCalledWith(1);
  });
});
