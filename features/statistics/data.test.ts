import { describe, expect, it, vi } from 'vitest';
import type { Payload } from 'payload';
import {
  findPublicOpponentDetail,
  findPublicOpponentSlugs,
  findPublicOpponentStatistics,
  findPublicStatistics,
} from './data';
import {
  computeOpponentHeadToHead,
  computeOpponentStats,
} from './opponent-stats';

vi.mock('@/payload/config/requestPayloadConfig', () => ({
  getRequestPayloadConfig: () => Promise.resolve({}),
}));

type CollectionDocsMap = {
  seasons: Record<string, unknown>[];
  leagues: Record<string, unknown>[];
  teams: Record<string, unknown>[];
  matches: Record<string, unknown>[];
  players: Record<string, unknown>[];
  venues?: Record<string, unknown>[];
};

function createMockPayload(
  docsByCollection: CollectionDocsMap,
  { filterPlayedMatches = false }: { filterPlayedMatches?: boolean } = {},
): Payload {
  const find = vi.fn(
    ({
      collection,
      where,
    }: {
      collection: keyof CollectionDocsMap;
      where?: unknown;
    }) =>
      Promise.resolve({
        docs: (docsByCollection[collection] ?? []).filter((doc) => {
          if (
            !filterPlayedMatches ||
            collection !== 'matches' ||
            where === undefined
          ) {
            return true;
          }
          return (
            (where as { status?: { equals?: string } }).status?.equals ===
              undefined ||
            doc.status ===
              (where as { status: { equals: string } }).status.equals
          );
        }),
      }),
  );
  return { find } as unknown as Payload;
}

describe('findPublicStatistics', () => {
  it('handles empty collections without querying players', async () => {
    const payload = createMockPayload({
      seasons: [
        { id: 1, name: '   ' },
        { id: 2, name: null },
      ],
      leagues: [],
      teams: [],
      matches: [],
      players: [],
    });

    const result = await findPublicStatistics('999', payload);

    expect(result.seasons).toEqual([]);
    expect(result.selectedSeasonId).toBeNull();
    expect(result.divisionName).toBeNull();
    expect(result.matchCount).toBe(0);
    expect(result.players).toEqual([]);
    expect(result.goalMinutes).toEqual([]);
    expect(result.goalMinutesByCategory).toEqual({
      competition: [],
      friendly: [],
    });
    expect(result.venues).toEqual([]);
    expect(result.venuesByCategory).toEqual({
      competition: [],
      friendly: [],
    });
    expect(payload.find).toHaveBeenCalledTimes(4);
  });

  it('aggregates competition and friendly results, minute buckets, and player sorting tie-breakers', async () => {
    const payload = createMockPayload({
      seasons: [
        { id: 10, name: '2026-2027' },
        { id: 11, name: '2025-2026' },
      ],
      leagues: [
        { id: 1, name: 'JM Silver Liga', type: 'competition' },
        { id: 2, name: 'Oefenreeks', type: 'Vriendschappelijk' },
        { id: 3, name: 'Friendly Cup', type: 'friendly' },
      ],
      teams: [
        { id: 100, name: 'Goldgetters A', slug: 'goldgetters' },
        { id: 101, name: 'ZVC Goldgetters B', slug: 'zvc-goldgetters' },
        { id: 102, name: 'ZVC Goldgetters Legends', slug: 'legends' },
        { id: 200, name: 'Tegenstander FC', slug: 'tegenstander' },
      ],
      matches: [
        // Win as homeTeam (competition)
        {
          id: 1,
          season: { id: 10 },
          league: { id: 1 },
          homeTeam: { id: 100 },
          awayTeam: 200,
          homeScore: 4,
          awayScore: 2,
          appearances: [{ id: 1 }, 2, 3, 4, 99],
          events: [
            null,
            {
              eventType: 'goal',
              ownGoal: 'none',
              player: { id: 1 },
              assistPlayer: 2,
              minute: 5,
            },
            {
              eventType: 'goal',
              ownGoal: 'none',
              player: 2,
              assistPlayer: 1,
              minute: 55,
            },
            {
              eventType: 'goal',
              ownGoal: 'goldgetters',
              player: null,
              assistPlayer: null,
              minute: 15,
            },
            {
              eventType: 'goal',
              ownGoal: 'opponent',
              player: null,
              assistPlayer: null,
              minute: -1,
            },
            { eventType: 'yellow-card', player: 3, minute: 22 },
            { eventType: 'red-card', player: 4, minute: 35 },
          ],
        },
        // Draw as awayTeam (competition)
        {
          id: 2,
          season: 10,
          league: 1,
          homeTeam: 200,
          awayTeam: { id: 101 },
          homeScore: 1,
          awayScore: 1,
          appearances: [2, 3, 4],
          events: [
            {
              eventType: 'goal',
              ownGoal: 'none',
              player: null,
              assistPlayer: null,
              minute: 42,
            },
          ],
        },
        // Loss as awayTeam (friendly), plus missing scores / unknown teams
        {
          id: 3,
          season: 10,
          league: 2,
          homeTeam: 200,
          awayTeam: 102,
          homeScore: 3,
          awayScore: 0,
          appearances: [3, 4],
          events: 'invalid-events',
        },
        // Match without scores
        {
          id: 4,
          season: 10,
          league: 3,
          homeTeam: 100,
          awayTeam: 200,
          homeScore: null,
          awayScore: null,
          appearances: null,
          events: [],
        },
        // Match where neither team is Goldgetters and league is null
        {
          id: 5,
          season: 10,
          league: null,
          homeTeam: 200,
          awayTeam: 201,
          homeScore: 2,
          awayScore: 0,
          appearances: [],
          events: [],
        },
        // Different season (excluded when filtering by season 10)
        {
          id: 6,
          season: 11,
          league: 1,
          homeTeam: 100,
          awayTeam: 200,
          homeScore: 5,
          awayScore: 0,
          appearances: [1],
          events: [],
        },
      ],
      players: [
        { id: 1, name: 'Anke', shirtNumber: 9 },
        { id: 2, name: 'Bram', shirtNumber: 10 },
        { id: 3, name: 'Dries', shirtNumber: null },
        { id: 4, name: 'Cedric', shirtNumber: 4 },
        { id: 99, name: '   ', shirtNumber: 99 },
      ],
    });

    const result = await findPublicStatistics('10', payload);

    expect(result.selectedSeasonId).toBe('10');
    expect(result.divisionName).toBe('JM Silver Liga');
    expect(result.matchCount).toBe(5);

    expect(result.results.competition).toEqual({
      matchCount: 3,
      wins: 1,
      draws: 1,
      losses: 0,
      goalsFor: 5,
      goalsAgainst: 3,
    });
    expect(result.results.friendly).toEqual({
      matchCount: 2,
      wins: 0,
      draws: 0,
      losses: 1,
      goalsFor: 0,
      goalsAgainst: 3,
    });

    // Player 99 has blank name so is omitted; players 1 & 2 both have 1 goal, 1 assist;
    // player 2 has 2 appearances vs player 1's 1 appearance; players 3 & 4 tie on goals/assists/appearances -> name sort
    expect(result.players.map((player) => player.playerName)).toEqual([
      'Bram',
      'Anke',
      'Cedric',
      'Dries',
    ]);
    expect(
      result.playersByCategory.friendly.map((player) => player.playerName),
    ).toEqual(['Cedric', 'Dries']);

    expect(result.goalMinutes).toEqual([
      {
        label: "0-10'",
        scored: 1,
        scoredRegular: 1,
        scoredOwnGoal: 0,
        conceded: 0,
        concededRegular: 0,
        concededOwnGoal: 0,
      },
      {
        label: "11-20'",
        scored: 0,
        scoredRegular: 0,
        scoredOwnGoal: 0,
        conceded: 1,
        concededRegular: 0,
        concededOwnGoal: 1,
      },
      {
        label: "21-30'",
        scored: 0,
        scoredRegular: 0,
        scoredOwnGoal: 0,
        conceded: 0,
        concededRegular: 0,
        concededOwnGoal: 0,
      },
      {
        label: "31-40'",
        scored: 0,
        scoredRegular: 0,
        scoredOwnGoal: 0,
        conceded: 0,
        concededRegular: 0,
        concededOwnGoal: 0,
      },
      {
        label: "41-50'",
        scored: 0,
        scoredRegular: 0,
        scoredOwnGoal: 0,
        conceded: 1,
        concededRegular: 1,
        concededOwnGoal: 0,
      },
      {
        label: "51+'",
        scored: 1,
        scoredRegular: 1,
        scoredOwnGoal: 0,
        conceded: 0,
        concededRegular: 0,
        concededOwnGoal: 0,
      },
    ]);
  });

  it('handles all-seasons query when no seasonId is provided and no competition league exists', async () => {
    const payload = createMockPayload({
      seasons: [{ id: 10, name: '2026-2027' }],
      leagues: [{ id: 2, name: 'Vriendschappelijk', type: 'friendly' }],
      teams: [{ id: 100, name: 'Goldgetters', slug: 'goldgetters' }],
      matches: [
        {
          id: 1,
          season: 10,
          league: 2,
          homeTeam: 100,
          awayTeam: 200,
          homeScore: 2,
          awayScore: 1,
          appearances: [],
          events: [],
        },
      ],
      players: [],
    });

    const result = await findPublicStatistics(undefined, payload);

    expect(result.selectedSeasonId).toBe('10');
    expect(result.divisionName).toBeNull();
    expect(result.matchCount).toBe(1);
    expect(result.results.friendly).toEqual({
      matchCount: 1,
      wins: 1,
      draws: 0,
      losses: 0,
      goalsFor: 2,
      goalsAgainst: 1,
    });

    const allSeasonsResult = await findPublicStatistics('all', payload);
    expect(allSeasonsResult.selectedSeasonId).toBeNull();
    expect(allSeasonsResult.matchCount).toBe(1);
  });

  it('aggregates played matches by venue for the selected season', async () => {
    const payload = createMockPayload({
      seasons: [
        { id: 10, name: '2026-2027' },
        { id: 11, name: '2025-2026' },
      ],
      leagues: [{ id: 1, name: 'JM Silver Liga', type: 'competition' }],
      teams: [
        { id: 100, name: 'Goldgetters', slug: 'goldgetters' },
        { id: 200, name: 'Tegenstander', slug: 'tegenstander' },
      ],
      venues: [
        { id: 50, name: 'Sporthal Kouter' },
        { id: 51, name: 'De Nekker' },
        { id: 52, name: '   ' },
      ],
      matches: [
        {
          id: 1,
          season: 10,
          league: 1,
          venue: { id: 50 },
          date: '2026-10-16T20:00:00.000Z',
          homeTeam: 100,
          awayTeam: 200,
          homeScore: 5,
          awayScore: 2,
          appearances: [],
          events: [],
        },
        {
          id: 2,
          season: 10,
          league: 1,
          venue: 50,
          date: '2026-11-01',
          homeTeam: 200,
          awayTeam: 100,
          homeScore: 3,
          awayScore: 3,
          appearances: [],
          events: [],
        },
        {
          id: 3,
          season: 10,
          league: 1,
          venue: 51,
          date: '2026-09-20T19:00:00.000Z',
          homeTeam: 200,
          awayTeam: 100,
          homeScore: 4,
          awayScore: 1,
          appearances: [],
          events: [],
        },
        // Ignored due to blank venue name
        {
          id: 4,
          season: 10,
          league: 1,
          venue: 52,
          date: '2026-12-01',
          homeTeam: 100,
          awayTeam: 200,
          homeScore: 2,
          awayScore: 0,
          appearances: [],
          events: [],
        },
        // Other season should be excluded when filtering by season 10
        {
          id: 5,
          season: 11,
          league: 1,
          venue: 51,
          date: '2025-10-10',
          homeTeam: 100,
          awayTeam: 200,
          homeScore: 6,
          awayScore: 0,
          appearances: [],
          events: [],
        },
      ],
      players: [],
    });

    const result = await findPublicStatistics('10', payload);

    expect(result.venues).toEqual([
      {
        venueId: 50,
        venueName: 'Sporthal Kouter',
        matchCount: 2,
        wins: 1,
        draws: 1,
        losses: 0,
        goalsFor: 8,
        goalsAgainst: 5,
        lastPlayedAt: '2026-11-01',
      },
      {
        venueId: 51,
        venueName: 'De Nekker',
        matchCount: 1,
        wins: 0,
        draws: 0,
        losses: 1,
        goalsFor: 1,
        goalsAgainst: 4,
        lastPlayedAt: '2026-09-20',
      },
    ]);
    expect(result.venuesByCategory.competition).toEqual(result.venues);
    expect(result.venuesByCategory.friendly).toEqual([]);
  });

  it('scopes matches query to the selected season and retries transient socket failures', async () => {
    const socketError = Object.assign(new Error('other side closed'), {
      code: 'UND_ERR_SOCKET',
    });
    const fetchFailedError = new Error('fetch failed', { cause: socketError });
    const find = vi.fn(
      ({ collection }: { collection: keyof CollectionDocsMap }) => {
        const matchCalls = find.mock.calls.filter(
          ([arg]) => arg.collection === 'matches',
        ).length;
        if (collection === 'matches' && matchCalls === 1) {
          return Promise.reject(fetchFailedError);
        }
        const docsByCollection: CollectionDocsMap = {
          seasons: [{ id: 10, name: '2026-2027' }],
          leagues: [],
          teams: [],
          matches: [],
          players: [],
        };
        return Promise.resolve({ docs: docsByCollection[collection] ?? [] });
      },
    );
    const payload = { find } as unknown as Payload;

    const result = await findPublicStatistics('10', payload);

    const expectedMatchCalls = 2;
    expect(result.selectedSeasonId).toBe('10');
    expect(
      find.mock.calls.filter(([arg]) => arg.collection === 'matches'),
    ).toHaveLength(expectedMatchCalls);
    expect(find).toHaveBeenCalledWith(
      expect.objectContaining({
        collection: 'matches',
        where: {
          and: [{ status: { equals: 'played' } }, { season: { equals: 10 } }],
        },
      }),
    );
  });
});

describe('findPublicOpponentStatistics', () => {
  it('counts completed results from either home or away while omitting incomplete and unrelated matches', async () => {
    const payload = createMockPayload(
      {
        seasons: [],
        leagues: [],
        teams: [
          { id: 1, name: 'Goldgetters A', slug: 'goldgetters' },
          { id: 2, name: 'ZVC Goldgetters B', slug: 'zvc-goldgetters' },
          { id: 10, name: 'Tegenstander FC', slug: 'tegenstander-fc' },
          { id: 11, name: 'Andere club', slug: 'andere-club' },
        ],
        matches: [
          {
            status: 'played',
            homeTeam: 1,
            awayTeam: 10,
            homeScore: 3,
            awayScore: 1,
          },
          {
            status: 'played',
            homeTeam: 10,
            awayTeam: 2,
            homeScore: 0,
            awayScore: 0,
          },
          {
            status: 'played',
            homeTeam: 1,
            awayTeam: 10,
            homeScore: null,
            awayScore: null,
          },
          {
            status: 'played',
            homeTeam: 10,
            awayTeam: 11,
            homeScore: 2,
            awayScore: 1,
          },
          {
            status: 'scheduled',
            homeTeam: 1,
            awayTeam: 10,
            homeScore: 5,
            awayScore: 0,
          },
          {
            status: 'postponed',
            homeTeam: 1,
            awayTeam: 10,
            homeScore: 4,
            awayScore: 0,
          },
          {
            status: 'cancelled',
            homeTeam: 1,
            awayTeam: 10,
            homeScore: 3,
            awayScore: 0,
          },
        ],
        players: [],
      },
      { filterPlayedMatches: true },
    );

    const result = await findPublicOpponentStatistics(payload);

    expect(result).toEqual([
      {
        opponentId: '10',
        opponentSlug: 'tegenstander-fc',
        opponentName: 'Tegenstander FC',
        opponentLogo: null,
        matchCount: 2,
        wins: 1,
        draws: 1,
        losses: 0,
        goalsFor: 3,
        goalsAgainst: 1,
      },
    ]);
    expect(payload.find).toHaveBeenCalledTimes(2);
    expect(payload.find).toHaveBeenCalledWith(
      expect.objectContaining({
        collection: 'matches',
        where: { status: { equals: 'played' } },
      }),
    );
  });
});

describe('computeOpponentHeadToHead', () => {
  it('computes home/away perspective, draws, missing scores, lastMatchDate, and goalDifference', () => {
    const goldgettersTeamIds = new Set(['1', '2']);
    const result = computeOpponentHeadToHead(
      [
        {
          date: '2026-09-10',
          homeTeamId: '1',
          awayTeamId: '10',
          homeScore: 4,
          awayScore: 1,
        },
        {
          date: '2026-10-05',
          homeTeamId: '10',
          awayTeamId: '2',
          homeScore: 2,
          awayScore: 2,
        },
        {
          date: '2026-11-12',
          homeTeamId: '10',
          awayTeamId: '1',
          homeScore: 5,
          awayScore: 3,
        },
        {
          date: '2026-12-01',
          homeTeamId: '1',
          awayTeamId: '10',
          homeScore: null,
          awayScore: null,
        },
      ],
      goldgettersTeamIds,
    );

    expect(result).toEqual({
      matchCount: 3,
      wins: 1,
      draws: 1,
      losses: 1,
      goalsFor: 9,
      goalsAgainst: 8,
      goalDifference: 1,
      lastMatchDate: '2026-11-12',
    });
  });
});

describe('findPublicOpponentDetail', () => {
  it('selects only public team fields, excludes Goldgetters teams, filters played matches, and falls back to ID', async () => {
    const payload = createMockPayload(
      {
        seasons: [],
        leagues: [],
        teams: [
          {
            id: 1,
            name: 'ZVC Goldgetters',
            slug: 'goldgetters',
            contactEmail: 'secret@example.com',
          },
          {
            id: 10,
            name: 'Hocus Focus',
            slug: 'hocus-focus',
            website: 'www.hocusfocus.be',
            contactEmail: 'private@hocusfocus.be',
            contactPhone: '+32 470 00 00 00',
            image: {
              mimeType: 'image/jpeg',
              alt: 'Ploegfoto',
              sizes: { w960: { filename: 'photo-960.webp' } },
            },
            logo: {
              mimeType: 'image/gif',
              sizes: { w480: { filename: 'logo leest d-480.webp' } },
            },
          },
          {
            id: 11,
            name: 'No Slug FC',
            slug: null,
            website: 'javascript:alert(1)',
          },
        ],
        matches: [
          {
            id: 101,
            status: 'played',
            date: '2026-10-12',
            homeTeam: 1,
            awayTeam: 10,
            homeScore: 6,
            awayScore: 2,
            venue: { id: 5, name: 'Sporthal Kouter' },
          },
          {
            id: 103,
            status: 'played',
            date: '2026-09-10',
            homeTeam: 10,
            awayTeam: 1,
            homeScore: 4,
            awayScore: 2,
          },
          {
            id: 104,
            status: 'played',
            date: '2026-08-03',
            homeTeam: 10,
            awayTeam: 1,
            homeScore: 3,
            awayScore: 3,
          },
          {
            id: 102,
            status: 'scheduled',
            date: '2026-12-20',
            homeTeam: 10,
            awayTeam: 1,
            homeScore: 0,
            awayScore: 0,
            venue: { id: 5, name: 'Sporthal Kouter' },
          },
        ],
        players: [],
      },
      { filterPlayedMatches: true },
    );

    const bySlug = await findPublicOpponentDetail('hocus-focus', payload);
    expect(bySlug).toEqual({
      id: '10',
      slug: 'hocus-focus',
      name: 'Hocus Focus',
      website: 'https://www.hocusfocus.be/',
      photo: {
        src: '/api/media/file/photo-960.webp',
        alt: 'Ploegfoto',
      },
      logo: {
        src: '/api/media/file/logo%20leest%20d-480.webp',
        alt: 'Logo Hocus Focus',
      },
      stats: {
        matchCount: 3,
        wins: 1,
        draws: 1,
        losses: 1,
        goalsFor: 11,
        goalsAgainst: 9,
        goalDifference: 2,
        lastMatchDate: '2026-10-12',
      },
      matches: [
        {
          id: '101',
          date: '2026-10-12',
          venueName: 'Sporthal Kouter',
          homeTeamName: 'ZVC Goldgetters',
          awayTeamName: 'Hocus Focus',
          homeScore: 6,
          awayScore: 2,
          opponentAtHome: false,
          outcome: 'W',
        },
        {
          id: '103',
          date: '2026-09-10',
          venueName: null,
          homeTeamName: 'Hocus Focus',
          awayTeamName: 'ZVC Goldgetters',
          homeScore: 4,
          awayScore: 2,
          opponentAtHome: true,
          outcome: 'V',
        },
        {
          id: '104',
          date: '2026-08-03',
          venueName: null,
          homeTeamName: 'Hocus Focus',
          awayTeamName: 'ZVC Goldgetters',
          homeScore: 3,
          awayScore: 3,
          opponentAtHome: true,
          outcome: 'G',
        },
      ],
    });

    expect(payload.find).toHaveBeenCalledWith(
      expect.objectContaining({
        collection: 'teams',
        select: {
          name: true,
          slug: true,
          website: true,
          image: true,
          logo: true,
        },
      }),
    );

    expect(await findPublicOpponentDetail('goldgetters', payload)).toBeNull();

    const byId = await findPublicOpponentDetail('11', payload);
    expect(byId?.slug).toBe('11');
    expect(byId?.website).toBeNull();
  });

  it('rejects non-http(s) URL schemes such as data: and javascript:', async () => {
    const payload = createMockPayload({
      seasons: [],
      leagues: [],
      teams: [
        {
          id: 20,
          name: 'Data Scheme FC',
          slug: 'data-scheme-fc',
          website: 'data:text/html,<script>alert(1)</script>',
        },
      ],
      matches: [],
      players: [],
    });

    const result = await findPublicOpponentDetail('data-scheme-fc', payload);
    expect(result?.website).toBeNull();
  });
});

describe('opponent route edge cases', () => {
  it('sorts dated fixtures first and omits unrelated and incomplete results', async () => {
    const matches = [
      { id: 1, homeTeam: 2, awayTeam: 1, homeScore: 0, awayScore: 1 },
      {
        id: 2,
        homeTeam: 1,
        awayTeam: 2,
        homeScore: 2,
        awayScore: 0,
        date: '2026-09-10',
        venue: 9,
      },
      {
        id: 3,
        homeTeam: 1,
        awayTeam: 2,
        homeScore: 1,
        awayScore: 1,
        date: '2026-09-12',
        venue: { id: 7 },
      },
      { id: 4, homeTeam: 2, awayTeam: 1, homeScore: 1, awayScore: 3 },
      { id: 5, homeTeam: 1, awayTeam: 2, homeScore: 4 },
      { id: 6, homeTeam: 2, awayTeam: 3, homeScore: 4, awayScore: 0 },
      { id: 7, homeTeam: 1, awayTeam: 3, homeScore: 3, awayScore: 1 },
      { id: 8, homeTeam: 1, homeScore: 4, awayScore: 0 },
    ];
    const payload = createMockPayload({
      seasons: [],
      leagues: [],
      players: [],
      teams: [
        { id: 1, name: 'ZVC Goldgetters' },
        { id: 2, name: 'Visitors', website: 'https://[' },
        { id: 3, name: '   ' },
      ],
      matches,
    });

    expect(await findPublicOpponentDetail(' ', payload)).toBeNull();
    expect(payload.find).not.toHaveBeenCalled();
    expect(await findPublicOpponentDetail('3', payload)).toBeNull();

    const detail = await findPublicOpponentDetail('2', payload);
    expect(detail?.matches.map(({ id }) => id)).toEqual(['3', '2', '1', '4']);
    expect(detail?.matches.every(({ venueName }) => venueName === null)).toBe(
      true,
    );
    expect(detail?.stats).toMatchObject({
      matchCount: 4,
      wins: 3,
      draws: 1,
      losses: 0,
      lastMatchDate: '2026-09-12',
    });
    expect(detail?.website).toBeNull();
    expect(await findPublicOpponentSlugs(payload)).toEqual(['2']);

    vi.mocked(payload.find).mockRejectedValue(new Error('Unavailable'));
    expect(await findPublicOpponentSlugs(payload)).toEqual([]);
  });

  it('breaks ranking ties by wins, goal difference, and name', () => {
    const club = '1';
    const match = (opponent: string, homeScore: number, awayScore: number) => ({
      homeTeamId: club,
      awayTeamId: opponent,
      homeScore,
      awayScore,
    });
    const logos = new Map([['2', { src: '/crest.webp', alt: 'Crest' }]]);
    const rows = computeOpponentStats(
      [
        match('2', 4, 0),
        match('3', 1, 0),
        match('4', 1, 0),
        match('5', 0, 0),
        { ...match('5', 1, 0), awayTeamId: null },
      ],
      new Set([club]),
      new Map([
        ['2', 'Zebra'],
        ['3', 'Beta'],
        ['4', 'Alpha'],
        ['5', 'Draw'],
      ]),
      new Map([['2', 'zebra']]),
      logos,
    );

    expect(rows.map(({ opponentName }) => opponentName)).toEqual([
      'Zebra',
      'Alpha',
      'Beta',
      'Draw',
    ]);
    expect(rows[0]).toMatchObject({
      opponentSlug: 'zebra',
      opponentLogo: logos.get('2'),
    });
  });
});
