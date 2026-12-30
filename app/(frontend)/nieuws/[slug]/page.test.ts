// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
import {
  NEWS_RSS_FEED_PATH,
  NEWS_RSS_FEED_TITLE,
} from '@/features/seo/metadata';

vi.mock('@/features/news/data', () => ({
  findPublishedNewsBySlug: vi.fn((slug: string) =>
    Promise.resolve(
      slug === 'test-artikel'
        ? {
            id: '1',
            slug: 'test-artikel',
            title: 'Testartikel',
            publishedAt: '2026-12-27T12:00:00.000Z',
          }
        : null,
    ),
  ),
  findRelatedPublishedNews: vi.fn(() => Promise.resolve([])),
  listPublishedNewsSlugs: vi.fn(() => Promise.resolve([])),
}));

describe('news detail metadata', () => {
  it('preserves canonical and RSS autodiscovery alternates for published articles', async () => {
    const { generateMetadata } = await import('./page');
    const metadata = await generateMetadata({
      params: Promise.resolve({ slug: 'test-artikel' }),
    });

    expect(metadata.title).toBe('Testartikel');
    expect(metadata.alternates).toEqual({
      canonical: '/nieuws/test-artikel',
      types: {
        ['application/rss+xml']: [
          {
            url: NEWS_RSS_FEED_PATH,
            title: NEWS_RSS_FEED_TITLE,
          },
        ],
      },
    });
  });
});
