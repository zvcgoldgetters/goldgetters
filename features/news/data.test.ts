import { describe, expect, it, vi } from 'vitest';
import {
  findPublishedNewsBySlug,
  findRelatedPublishedNews,
  listPublishedNewsSlugs,
} from './data';

const EXPECTED_RETRY_CALLS = 2;

describe('findPublishedNewsBySlug unit behavior', () => {
  it('returns null for blank slugs without querying payload', async () => {
    const find = vi.fn();
    const result = await findPublishedNewsBySlug('   ', { find });

    expect(result).toBeNull();
    expect(find).not.toHaveBeenCalled();
  });

  it('retries transient network errors and maps public fields only', async () => {
    const transientError = Object.assign(new Error('fetch failed'), {
      code: 'ECONNRESET',
    });
    const find = vi
      .fn()
      .mockRejectedValueOnce(transientError)
      .mockResolvedValueOnce({
        docs: [
          {
            id: 42,
            title: 'Seizoensopener',
            slug: 'seizoensopener',
            publishedAt: '2026-09-01T10:00:00.000Z',
            author: {
              displayName: 'Club Reporter',
              email: 'private@example.invalid',
            },
            owner: { email: 'owner@example.invalid' },
            body: { root: { children: [] } },
          },
        ],
      });

    const result = await findPublishedNewsBySlug('seizoensopener', { find });

    expect(find).toHaveBeenCalledTimes(EXPECTED_RETRY_CALLS);
    expect(result).toEqual({
      id: '42',
      title: 'Seizoensopener',
      slug: 'seizoensopener',
      publishedAt: '2026-09-01T10:00:00.000Z',
      authorName: 'Club Reporter',
      readingTimeMinutes: 1,
      image: null,
      body: { root: { children: [] } },
    });
    expect(JSON.stringify(result)).not.toContain('private@example.invalid');
    expect(JSON.stringify(result)).not.toContain('owner@example.invalid');
  });

  it('returns null when no matching published doc exists', async () => {
    const find = vi.fn().mockResolvedValueOnce({ docs: [] });
    const result = await findPublishedNewsBySlug('missing', { find });

    expect(result).toBeNull();
    expect(find).toHaveBeenCalledTimes(1);
  });
});

describe('listPublishedNewsSlugs', () => {
  it('paginates and returns only valid published slugs', async () => {
    const find = vi
      .fn()
      .mockResolvedValueOnce({
        docs: [{ slug: 'first-story' }, { slug: '' }, { slug: null }],
        totalPages: 2,
      })
      .mockResolvedValueOnce({
        docs: [{ slug: 'second-story' }],
        totalPages: 2,
      });

    await expect(listPublishedNewsSlugs({ find })).resolves.toEqual([
      'first-story',
      'second-story',
    ]);
    expect(find).toHaveBeenCalledTimes(2);
    expect(find).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({ page: 1, limit: 100, draft: false }),
    );
    expect(find).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({ page: 2, limit: 100, draft: false }),
    );
  });
});

describe('findRelatedPublishedNews', () => {
  it('returns no results for a blank excluded slug without querying Payload', async () => {
    const find = vi.fn();

    await expect(findRelatedPublishedNews('   ', { find })).resolves.toEqual(
      [],
    );
    expect(find).not.toHaveBeenCalled();
  });

  it('returns only valid public summaries and normalizes their excerpts', async () => {
    const find = vi.fn().mockResolvedValue({
      docs: [
        {
          id: 17,
          title: 'Wedstrijdverslag',
          slug: 'wedstrijdverslag',
          publishedAt: '2026-10-04T12:00:00.000Z',
          body: {
            root: {
              children: [
                {
                  type: 'paragraph',
                  children: [{ type: 'text', text: ' Eerste   verslag. ' }],
                },
              ],
            },
          },
          author: { email: 'private@example.invalid' },
        },
        { id: 18, title: 99, slug: 'invalid-title' },
        { id: 19, title: 'Geen slug', slug: null },
      ],
    });

    const result = await findRelatedPublishedNews(' actuele ', { find });

    expect(result).toEqual([
      {
        id: '17',
        title: 'Wedstrijdverslag',
        slug: 'wedstrijdverslag',
        publishedAt: '2026-10-04T12:00:00.000Z',
        excerpt: 'Eerste verslag.',
      },
    ]);
    expect(find).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(result)).not.toContain('private@example.invalid');
  });
});
