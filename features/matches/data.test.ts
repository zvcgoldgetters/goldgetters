import { describe, expect, it, vi } from 'vitest';
import { findPublicMatchById, findPublicMatches } from './data';

const EXPECTED_RETRY_CALLS = 2;

describe('matches data unit behavior', () => {
  it('short-circuits invalid match IDs without querying payload', async () => {
    const find = vi.fn();

    expect(await findPublicMatchById('', { find })).toBeNull();
    expect(await findPublicMatchById('   ', { find })).toBeNull();
    expect(await findPublicMatchById(-1, { find })).toBeNull();
    expect(await findPublicMatchById('0', { find })).toBeNull();
    expect(await findPublicMatchById('abc', { find })).toBeNull();
    expect(await findPublicMatchById('1e2', { find })).toBeNull();
    expect(
      await findPublicMatchById(String(Number.MAX_SAFE_INTEGER + 1), { find }),
    ).toBeNull();
    expect(find).not.toHaveBeenCalled();
  });

  it('retries transient errors when listing public matches', async () => {
    const transientError = Object.assign(new Error('fetch failed'), {
      code: 'ECONNRESET',
    });
    const find = vi
      .fn()
      .mockRejectedValueOnce(transientError)
      .mockResolvedValueOnce({
        docs: [
          {
            id: 7,
            title: 'Speeldag 7',
            date: '2026-11-15T20:00:00.000Z',
            status: 'scheduled',
            homeTeam: null,
            awayTeam: null,
            homeScore: null,
            awayScore: null,
            season: null,
            league: null,
            venue: null,
          },
        ],
      });

    const matches = await findPublicMatches({ find });

    expect(find).toHaveBeenCalledTimes(EXPECTED_RETRY_CALLS);
    expect(matches).toHaveLength(1);
    expect(matches[0]?.title).toBe('Speeldag 7');
  });
});
