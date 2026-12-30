import { describe, expect, it, vi } from 'vitest';
import { findPublicPlayerById, normalizePlayerLookupId } from './player-data';

describe('normalizePlayerLookupId', () => {
  it('accepts positive safe integer IDs and rejects invalid or unsafe IDs', () => {
    expect(normalizePlayerLookupId(7)).toBe(7);
    expect(normalizePlayerLookupId(' 7 ')).toBe(7);
    expect(normalizePlayerLookupId(0)).toBeNull();
    expect(normalizePlayerLookupId(-1)).toBeNull();
    expect(normalizePlayerLookupId(1.5)).toBeNull();
    expect(normalizePlayerLookupId(Number.MAX_SAFE_INTEGER + 1)).toBeNull();
    expect(normalizePlayerLookupId('01')).toBeNull();
    expect(normalizePlayerLookupId('9007199254740993')).toBeNull();
    expect(normalizePlayerLookupId('not-an-id')).toBeNull();
  });
});

describe('findPublicPlayerById', () => {
  it('does not query Payload for invalid IDs', async () => {
    const find = vi.fn();

    await expect(
      findPublicPlayerById('9007199254740993', { find } as never),
    ).resolves.toBeNull();
    expect(find).not.toHaveBeenCalled();
  });

  it('returns null for missing and nameless player records', async () => {
    const missing = vi.fn().mockResolvedValueOnce({ docs: [] });
    await expect(
      findPublicPlayerById('7', { find: missing } as never),
    ).resolves.toBeNull();

    const nameless = vi.fn().mockResolvedValueOnce({
      docs: [{ id: 7, name: '   ', status: 'historical' }],
    });
    await expect(
      findPublicPlayerById('7', { find: nameless } as never),
    ).resolves.toBeNull();
  });

  it('returns public inactive-player data without private fields', async () => {
    const find = vi
      .fn()
      .mockResolvedValueOnce({
        docs: [
          {
            id: 7,
            name: 'Robin Historical',
            status: 'inactive',
            shirtNumber: null,
            photo: null,
            position: null,
            clubRole: null,
            joinedAt: null,
            licenseStatus: 'private fixture value',
            birthDate: '2000-01-01',
            user: { email: 'private@example.test' },
            email: 'private@example.test',
          },
        ],
      })
      .mockResolvedValue({ docs: [] });

    const result = await findPublicPlayerById('7', { find } as never);

    expect(result?.player).toMatchObject({
      id: '7',
      name: 'Robin Historical',
      status: 'inactive',
    });
    expect(find).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        where: {
          and: [
            { id: { equals: 7 } },
            { status: { in: ['active', 'reserve', 'historical', 'inactive'] } },
          ],
        },
        select: {
          name: true,
          status: true,
          shirtNumber: true,
          photo: true,
          position: true,
          clubRole: true,
          joinedAt: true,
        },
      }),
    );
    expect(JSON.stringify(result)).not.toMatch(
      /licenseStatus|birthDate|private@example\.test/,
    );
  });

  it('returns a public profile with empty category stats when no matches exist', async () => {
    const find = vi
      .fn()
      .mockResolvedValueOnce({
        docs: [
          {
            id: 7,
            name: 'Robin Test',
            status: 'active',
            shirtNumber: null,
            photo: null,
            position: null,
            clubRole: null,
            joinedAt: null,
          },
        ],
      })
      .mockResolvedValue({ docs: [] });

    const result = await findPublicPlayerById('7', { find } as never);

    expect(result?.player).toMatchObject({
      id: '7',
      name: 'Robin Test',
      initials: 'RT',
      status: 'active',
      shirtNumber: null,
      photo: null,
      position: null,
      clubRole: null,
      joinedYear: null,
    });
    expect(result?.competition.totals.matches).toBe(0);
    expect(result?.friendly.totals.matches).toBe(0);
    expect(find).toHaveBeenCalledTimes(6);
    expect(find).toHaveBeenNthCalledWith(1, {
      collection: 'players',
      where: {
        and: [
          { id: { equals: 7 } },
          { status: { in: ['active', 'reserve', 'historical', 'inactive'] } },
        ],
      },
      select: {
        name: true,
        status: true,
        shirtNumber: true,
        photo: true,
        position: true,
        clubRole: true,
        joinedAt: true,
      },
      depth: 1,
      limit: 1,
      overrideAccess: true,
    });
  });

  it('maps played competition data and filters training, incomplete, and non-participated matches', async () => {
    const find = vi
      .fn()
      .mockResolvedValueOnce({
        docs: [
          {
            id: 7,
            name: 'Robin Test',
            status: 'historical',
            shirtNumber: 10,
            photo: null,
            position: 'outfield',
            clubRole: 'captain',
            joinedAt: '2021-08-01T00:00:00.000Z',
          },
        ],
      })
      .mockResolvedValueOnce({
        docs: [
          {
            id: 100,
            status: 'played',
            date: '2026-09-10T20:00:00.000Z',
            season: { id: 10 },
            league: { id: 1 },
            homeTeam: { id: 20 },
            awayTeam: { id: 21 },
            homeScore: 5,
            awayScore: 2,
            appearances: [{ id: 7 }],
            events: [
              {
                eventType: 'goal',
                ownGoal: 'none',
                minute: 17,
                player: { id: 7 },
                assistPlayer: { id: 12 },
              },
              {
                eventType: 'yellow-card',
                ownGoal: 'none',
                minute: null,
                player: { id: 7 },
                assistPlayer: null,
              },
            ],
          },
          {
            id: 101,
            status: 'played',
            date: '2026-09-11T20:00:00.000Z',
            season: null,
            league: { id: 2 },
            homeTeam: null,
            awayTeam: { id: 999 },
            homeScore: null,
            awayScore: null,
            appearances: [{ id: 7 }],
            events: null,
          },
          {
            id: 102,
            status: 'played',
            date: '2026-09-12T20:00:00.000Z',
            league: { id: 3 },
          },
          { id: 103, status: 'scheduled', date: '2026-09-13T20:00:00.000Z' },
          { id: 104, status: 'played', date: '  ', league: { id: 1 } },
        ],
      })
      .mockResolvedValueOnce({ docs: [{ id: 10, name: '2026-2027' }] })
      .mockResolvedValueOnce({
        docs: [
          { id: 1, name: 'Liga Zemst', type: 'competition' },
          { id: 2, name: 'Tornooi', type: 'friendly' },
          { id: 3, name: 'Training', type: 'training' },
        ],
      })
      .mockResolvedValueOnce({
        docs: [
          { id: 20, name: 'ZVC Goldgetters', slug: 'goldgetters' },
          { id: 21, name: 'FC Test', slug: 'fc-test' },
        ],
      })
      .mockResolvedValueOnce({
        docs: [
          { id: 7, name: 'Robin Test' },
          { id: 12, name: 'Bjorn Test' },
          { id: 13, name: '  ' },
        ],
      });

    const result = await findPublicPlayerById(7, { find } as never);

    expect(result?.player.joinedYear).toBe(2021);
    expect(result?.competition.totals).toMatchObject({
      matches: 1,
      goals: 1,
      assists: 0,
      yellowCards: 1,
      wins: 1,
    });
    expect(result?.competition.matches[0]).toMatchObject({
      homeTeamName: 'ZVC Goldgetters',
      awayTeamName: 'FC Test',
      seasonName: '2026-2027',
      leagueName: 'Liga Zemst',
    });
    expect(result?.friendly.totals.matches).toBe(1);
    expect(result?.friendly.matches[0]).toMatchObject({
      homeTeamName: 'Thuisploeg',
      awayTeamName: 'Bezoekers',
      seasonName: null,
      leagueName: 'Tornooi',
      outcome: null,
    });
    expect(find).toHaveBeenCalledTimes(6);
  });
});
