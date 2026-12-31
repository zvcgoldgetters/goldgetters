import { describe, expect, it, vi } from 'vitest';
import type { Payload } from 'payload';
import { findPublicMatchById, findPublicMatches } from './data';

const EXPECTED_RETRY_CALLS = 2;

describe('matches data unit behavior', () => {
  it('resolves team and venue images while preserving null fallbacks', async () => {
    const sharedImage = {
      alt: 'Logo van Goldgetters',
      mimeType: 'image/png',
      sizes: { w960: { filename: 'goldgetters-logo.webp' } },
    };
    const find = vi.fn(({ collection }: { collection: string }) => {
      if (collection === 'matches') {
        return {
          docs: [
            {
              id: 7,
              title: 'Speeldag 7',
              date: '2026-11-15T20:00:00.000Z',
              status: 'scheduled',
              homeTeam: 1,
              awayTeam: 2,
              homeScore: null,
              awayScore: null,
              season: null,
              league: null,
              venue: 3,
            },
          ],
        };
      }
      if (collection === 'teams') {
        return {
          docs: [
            {
              id: 1,
              name: 'ZVC Goldgetters',
              slug: 'zvc-goldgetters',
              logo: sharedImage,
            },
            { id: 2, name: 'FC Bezoekers', slug: 'fc-bezoekers', logo: null },
          ],
        };
      }
      if (collection === 'venues') {
        return {
          docs: [
            {
              id: 3,
              name: 'Sporthal Centrum',
              address: null,
              mapUrl: null,
              image: sharedImage,
            },
          ],
        };
      }
      return { docs: [] };
    });

    const [match] = await findPublicMatches({ find } as unknown as Pick<
      Payload,
      'find'
    >);

    expect(match?.homeTeamId).toBe('1');
    expect(match?.homeTeamSlug).toBe('zvc-goldgetters');
    expect(match?.awayTeamId).toBe('2');
    expect(match?.awayTeamSlug).toBe('fc-bezoekers');
    expect(match?.homeTeamImage).toEqual({
      src: '/api/media/file/goldgetters-logo.webp',
      alt: 'Logo van Goldgetters',
    });
    expect(match?.awayTeamImage).toBeNull();
    expect(match?.venueImage).toEqual(match?.homeTeamImage);
  });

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

  it('omits a match detail when its required public fields are malformed', async () => {
    const find = vi.fn(({ collection }: { collection: string }) => {
      if (collection === 'matches') {
        return {
          docs: [
            {
              id: 8,
              title: '   ',
              date: '2026-11-15T20:00:00.000Z',
            },
          ],
        };
      }
      return { docs: [] };
    });

    await expect(
      findPublicMatchById(8, {
        find: find as unknown as Pick<Payload, 'find'>['find'],
      }),
    ).resolves.toBeNull();
    expect(find).toHaveBeenCalledTimes(1);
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

  it('includes only published linked albums with approved resized images on match detail', async () => {
    const validImage = {
      id: 101,
      alt: 'Doelpunt in de tweede helft',
      mimeType: 'image/jpeg',
      sizes: {
        w480: { filename: 'goal-480.webp' },
        w960: { filename: 'goal-960.webp' },
      },
    };
    const nonImage = {
      id: 102,
      alt: 'Wedstrijdverslag PDF',
      mimeType: 'application/pdf',
      sizes: { w960: { filename: 'report.pdf' } },
    };
    const find = vi.fn(
      ({ collection, where }: { collection: string; where?: unknown }) => {
        if (collection === 'matches') {
          return {
            docs: [
              {
                id: 7,
                title: 'Speeldag 7',
                date: '2026-11-15T20:00:00.000Z',
                status: 'played',
                homeTeam: null,
                awayTeam: null,
                homeScore: 2,
                awayScore: 1,
                season: null,
                league: null,
                venue: null,
                appearances: [],
                events: [],
              },
            ],
          };
        }
        if (collection === 'albums') {
          expect(where).toEqual({
            and: [
              { match: { equals: 7 } },
              { _status: { equals: 'published' } },
            ],
          });
          return {
            docs: [
              {
                id: 42,
                title: 'Speeldag 7 Fotoalbum',
                eventDate: '2026-11-15T22:00:00.000Z',
                photos: [validImage, nonImage],
              },
              {
                id: 43,
                title: 'Alleen PDF',
                eventDate: '2026-11-15T22:00:00.000Z',
                photos: [nonImage],
              },
            ],
          };
        }
        return { docs: [] };
      },
    );

    const detail = await findPublicMatchById(7, {
      find: find as unknown as Pick<Payload, 'find'>['find'],
    });

    expect(detail?.albums).toEqual([
      {
        id: 42,
        slug: 'speeldag-7-fotoalbum-42',
        title: 'Speeldag 7 Fotoalbum',
        eventDate: '2026-11-15T22:00:00.000Z',
        photoCount: 1,
        coverImage: {
          src: '/api/media/file/goal-960.webp',
          alt: 'Doelpunt in de tweede helft',
        },
      },
    ]);
  });
});
