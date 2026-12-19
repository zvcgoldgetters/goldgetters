import { describe, expect, it, vi } from 'vitest';
import { findPublishedNewsBySlug } from './data';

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
