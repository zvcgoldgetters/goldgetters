import { describe, expect, it } from 'vitest';
import {
  buildGoalTimingBuckets,
  classifyPlayerStatLeague,
  computePlayerMatchOutcome,
  createEmptyPlayerCategoryStats,
  derivePlayerCategoryStats,
  type PlayerMatchInput,
} from '@/lib/player-stats';

describe('player-stats', () => {
  it('creates empty category stats for categories without matches', () => {
    expect(createEmptyPlayerCategoryStats()).toMatchObject({
      totals: { matches: 0, goals: 0, assists: 0, teamGoalSharePct: null },
      seasons: [],
      matches: [],
      assistPartners: [],
      goalTimingBuckets: [],
    });
  });

  it('excludes Training and maps Liga Zemst / Beker to competition and Vriendschappelijk / Tornooi to friendly', () => {
    expect(
      classifyPlayerStatLeague({ name: 'Training', type: 'Training' }),
    ).toBeNull();
    expect(
      classifyPlayerStatLeague({ name: 'Liga Zemst', type: 'Liga Zemst' }),
    ).toBe('competition');
    expect(
      classifyPlayerStatLeague({
        name: 'Beker Liga Zemst',
        type: 'Beker Liga Zemst',
      }),
    ).toBe('competition');
    expect(
      classifyPlayerStatLeague({
        name: 'Vriendschappelijk',
        type: 'Vriendschappelijk',
      }),
    ).toBe('friendly');
    expect(classifyPlayerStatLeague({ name: 'Tornooi', type: 'Tornooi' })).toBe(
      'friendly',
    );
  });

  it('buckets 5-minute goal timings including 55+ overflow so late goals are never dropped', () => {
    const buckets = buildGoalTimingBuckets([0, 3, 5, 12, 55, 56, 60, 75, 119]);
    expect(buckets).toHaveLength(12);
    expect(buckets[0]).toEqual({ label: "1-5'", goals: 3 });
    expect(buckets[2]).toEqual({ label: "11-15'", goals: 1 });
    expect(buckets[10]).toEqual({ label: "51-55'", goals: 1 });
    expect(buckets[11]).toEqual({ label: "55+'", goals: 4 });
  });

  it('computes match outcomes relative to ZVC Goldgetters', () => {
    expect(
      computePlayerMatchOutcome({
        homeTeamName: 'ZVC Goldgetters',
        homeTeamSlug: 'goldgetters',
        awayTeamName: 'FC Test',
        awayTeamSlug: 'fc-test',
        homeScore: 6,
        awayScore: 3,
      }),
    ).toBe('W');
    expect(
      computePlayerMatchOutcome({
        homeTeamName: 'FC Test',
        homeTeamSlug: 'fc-test',
        awayTeamName: 'ZVC Goldgetters',
        awayTeamSlug: 'goldgetters',
        homeScore: 4,
        awayScore: 4,
      }),
    ).toBe('G');
    expect(
      computePlayerMatchOutcome({
        homeTeamName: 'FC Test',
        homeTeamSlug: 'fc-test',
        awayTeamName: 'ZVC Goldgetters',
        awayTeamSlug: 'goldgetters',
        homeScore: 5,
        awayScore: 2,
      }),
    ).toBe('V');
    expect(
      computePlayerMatchOutcome({
        homeTeamName: 'FC Test',
        homeTeamSlug: 'fc-test',
        awayTeamName: 'Other FC',
        awayTeamSlug: 'other-fc',
        homeScore: 2,
        awayScore: 1,
      }),
    ).toBeNull();
    expect(
      computePlayerMatchOutcome({
        homeTeamName: 'ZVC Goldgetters',
        homeTeamSlug: 'goldgetters',
        awayTeamName: 'FC Test',
        awayTeamSlug: 'fc-test',
        homeScore: null,
        awayScore: 1,
      }),
    ).toBeNull();
  });

  it('handles empty league values and aliases independently', () => {
    expect(classifyPlayerStatLeague({})).toBe('competition');
    expect(classifyPlayerStatLeague({ type: '  FRIENDLY  ' })).toBe('friendly');
    expect(classifyPlayerStatLeague({ type: 'tournament' })).toBe('friendly');
    expect(classifyPlayerStatLeague({ name: 'training' })).toBeNull();
  });

  it('derives player totals, season rows, match rows, assist partners, and goal buckets', () => {
    const matches: PlayerMatchInput[] = [
      {
        id: '100',
        date: '2026-09-10T20:00:00Z',
        seasonId: 's1',
        seasonName: '2026-2027',
        leagueName: 'Liga Zemst',
        leagueType: 'Liga Zemst',
        homeTeamName: 'ZVC Goldgetters',
        homeTeamSlug: 'goldgetters',
        awayTeamName: 'FC Opponent',
        awayTeamSlug: 'fc-opponent',
        homeScore: 5,
        awayScore: 2,
        appearancePlayerIds: ['1', '2'],
        events: [
          {
            eventType: 'goal',
            ownGoal: 'none',
            minute: 12,
            playerId: '1',
            assistPlayerId: '2',
          },
          {
            eventType: 'goal',
            ownGoal: 'none',
            minute: 62,
            playerId: '1',
            assistPlayerId: '2',
          },
          {
            eventType: 'goal',
            ownGoal: 'none',
            minute: 40,
            playerId: '2',
            assistPlayerId: '1',
          },
          {
            eventType: 'yellow-card',
            ownGoal: 'none',
            minute: 33,
            playerId: '1',
            assistPlayerId: null,
          },
        ],
      },
      {
        id: '101',
        date: '2025-10-12T20:00:00Z',
        seasonId: 's0',
        seasonName: '2025-2026',
        leagueName: 'Beker Liga Zemst',
        leagueType: 'Beker Liga Zemst',
        homeTeamName: 'FC Rival',
        homeTeamSlug: 'fc-rival',
        awayTeamName: 'ZVC Goldgetters',
        awayTeamSlug: 'goldgetters',
        homeScore: 4,
        awayScore: 3,
        appearancePlayerIds: ['1'],
        events: [],
      },
    ];

    const names = new Map([
      ['1', 'Robin'],
      ['2', 'Bjorn'],
    ]);

    const stats = derivePlayerCategoryStats(matches, '1', names);

    expect(stats.totals).toEqual({
      matches: 2,
      goals: 2,
      assists: 1,
      yellowCards: 1,
      redCards: 0,
      wins: 1,
      draws: 0,
      losses: 1,
      teamGoalsPlayed: 8,
      goalsPerMatch: 1,
      assistsPerMatch: 0.5,
      teamGoalSharePct: 25,
      teamAssistSharePct: 13,
    });
    expect(stats.seasons.map((season) => season.seasonName)).toEqual([
      '2026-2027',
      '2025-2026',
    ]);
    expect(stats.seasons[0]).toMatchObject({
      seasonName: '2026-2027',
      teamGoalsPlayed: 5,
      goalsPerMatch: 2,
      assistsPerMatch: 1,
      teamGoalSharePct: 40,
      teamAssistSharePct: 20,
    });
    expect(stats.seasons[1]).toMatchObject({
      seasonName: '2025-2026',
      teamGoalsPlayed: 3,
      goalsPerMatch: 0,
      assistsPerMatch: 0,
      teamGoalSharePct: 0,
      teamAssistSharePct: 0,
    });
    expect(stats.matches[0]).toMatchObject({
      goals: 2,
      assists: 1,
      teamGoals: 5,
      teamGoalSharePct: 60,
    });
    expect(stats.assistPartners).toEqual([
      {
        partnerId: '2',
        partnerName: 'Bjorn',
        assistedBy: 2,
        assistsGiven: 1,
        total: 3,
        playerReceivedTotal: 2,
        partnerReceivedTotal: 1,
        assistedByPct: 100,
        assistsGivenPct: 100,
      },
    ]);
    expect(stats.goalTimingBuckets[2]?.goals).toBe(1);
    expect(stats.goalTimingBuckets[11]?.goals).toBe(1);
  });

  it('includes assists in the per-match share of team goals', () => {
    const stats = derivePlayerCategoryStats(
      [
        {
          id: 'assist-only',
          date: '2026-09-10T20:00:00Z',
          seasonId: 's1',
          seasonName: '2026-2027',
          leagueName: 'Liga Zemst',
          leagueType: 'Liga Zemst',
          homeTeamName: 'ZVC Goldgetters',
          homeTeamSlug: 'goldgetters',
          awayTeamName: 'FC Opponent',
          awayTeamSlug: 'fc-opponent',
          homeScore: 6,
          awayScore: 2,
          appearancePlayerIds: ['1'],
          events: [
            {
              eventType: 'goal',
              ownGoal: 'none',
              minute: 12,
              playerId: '2',
              assistPlayerId: '1',
            },
          ],
        },
      ],
      '1',
      new Map([['1', 'Robin']]),
    );

    expect(stats.matches[0]).toMatchObject({
      goals: 0,
      assists: 1,
      teamGoals: 6,
      teamGoalSharePct: 17,
    });
  });

  it('uses D+A for one- and three-involvement examples', () => {
    const stats = derivePlayerCategoryStats(
      [
        { teamGoals: 2, assists: 1 },
        { teamGoals: 12, assists: 3 },
      ].map(({ teamGoals, assists }, index) => ({
        id: `assist-share-${index}`,
        date: '2026-09-10T20:00:00Z',
        seasonId: 's1',
        seasonName: '2026-2027',
        leagueName: 'Liga Zemst',
        leagueType: 'Liga Zemst',
        homeTeamName: 'ZVC Goldgetters',
        homeTeamSlug: 'goldgetters',
        awayTeamName: 'FC Opponent',
        awayTeamSlug: 'fc-opponent',
        homeScore: teamGoals,
        awayScore: 0,
        appearancePlayerIds: ['1'],
        events: Array.from({ length: assists }, (_, eventIndex) => ({
          eventType: 'goal' as const,
          ownGoal: 'none' as const,
          minute: eventIndex + 1,
          playerId: String(eventIndex + 2),
          assistPlayerId: '1',
        })),
      })),
      '1',
      new Map([['1', 'Robin']]),
    );

    expect(stats.matches.map((match) => match.teamGoalSharePct)).toEqual([
      50, 25,
    ]);
  });

  it('computes assist chemistry percentages using all matches in the category, including non-participated matches', () => {
    const stats = derivePlayerCategoryStats(
      [
        {
          id: '300',
          date: '2026-09-10T20:00:00Z',
          seasonId: 's1',
          seasonName: '2026-2027',
          leagueName: 'Liga Zemst',
          leagueType: 'Liga Zemst',
          homeTeamName: 'ZVC Goldgetters',
          homeTeamSlug: 'goldgetters',
          awayTeamName: 'FC Test',
          awayTeamSlug: 'fc-test',
          homeScore: 4,
          awayScore: 2,
          appearancePlayerIds: ['1', '2'],
          events: [
            {
              eventType: 'goal',
              ownGoal: 'none',
              minute: 10,
              playerId: '2',
              assistPlayerId: '1',
            },
          ],
        },
        {
          id: '301',
          date: '2026-09-17T20:00:00Z',
          seasonId: 's1',
          seasonName: '2026-2027',
          leagueName: 'Liga Zemst',
          leagueType: 'Liga Zemst',
          homeTeamName: 'ZVC Goldgetters',
          homeTeamSlug: 'goldgetters',
          awayTeamName: 'FC Two',
          awayTeamSlug: 'fc-two',
          homeScore: 3,
          awayScore: 1,
          appearancePlayerIds: ['2', '3'],
          events: [
            {
              eventType: 'goal',
              ownGoal: 'none',
              minute: 12,
              playerId: '2',
              assistPlayerId: '3',
            },
            {
              eventType: 'goal',
              ownGoal: 'none',
              minute: 22,
              playerId: '2',
              assistPlayerId: '3',
            },
          ],
        },
      ],
      '1',
      new Map([
        ['1', 'Robin'],
        ['2', 'Bjorn'],
        ['3', 'Sam'],
      ]),
    );

    // Player 1 did NOT play match 301, so teamGoalsPlayed is only 4 (not 7).
    expect(stats.totals.teamGoalsPlayed).toBe(4);
    expect(stats.assistPartners).toEqual([
      {
        partnerId: '2',
        partnerName: 'Bjorn',
        assistedBy: 0,
        assistsGiven: 1,
        total: 1,
        playerReceivedTotal: 0,
        partnerReceivedTotal: 3,
        assistedByPct: 0,
        assistsGivenPct: 33,
      },
    ]);
  });

  it('ignores non-participation and invalid own-goal or minute values', () => {
    const stats = derivePlayerCategoryStats(
      [
        {
          id: '200',
          date: '2026-09-10T20:00:00Z',
          seasonId: null,
          seasonName: null,
          leagueName: null,
          leagueType: null,
          homeTeamName: null,
          homeTeamSlug: null,
          awayTeamName: null,
          awayTeamSlug: null,
          homeScore: null,
          awayScore: null,
          appearancePlayerIds: [],
          events: [
            {
              eventType: 'goal',
              ownGoal: 'goldgetters',
              minute: 20,
              playerId: '1',
              assistPlayerId: null,
            },
          ],
        },
        {
          id: '201',
          date: '2026-09-11T20:00:00Z',
          seasonId: null,
          seasonName: null,
          leagueName: null,
          leagueType: null,
          homeTeamName: null,
          homeTeamSlug: null,
          awayTeamName: null,
          awayTeamSlug: null,
          homeScore: null,
          awayScore: null,
          appearancePlayerIds: ['1'],
          events: [
            {
              eventType: 'goal',
              ownGoal: 'none',
              minute: Number.NaN,
              playerId: '1',
              assistPlayerId: null,
            },
            {
              eventType: 'yellow-card',
              ownGoal: 'none',
              minute: null,
              playerId: '2',
              assistPlayerId: null,
            },
            {
              eventType: 'red-card',
              ownGoal: 'none',
              minute: null,
              playerId: '1',
              assistPlayerId: null,
            },
          ],
        },
      ],
      '1',
      new Map(),
    );

    expect(stats.totals).toMatchObject({
      matches: 1,
      goals: 1,
      assists: 0,
      yellowCards: 0,
      redCards: 1,
      goalsPerMatch: 1,
    });
    expect(stats.matches[0]).toMatchObject({
      homeTeamName: 'Thuisploeg',
      awayTeamName: 'Bezoekers',
      leagueName: null,
      outcome: null,
      teamGoals: 1,
      teamGoalSharePct: 100,
    });
    expect(stats.seasons[0]).toMatchObject({
      seasonId: 'unknown',
      seasonName: 'Onbekend seizoen',
    });
    expect(stats.goalTimingBuckets.every((bucket) => bucket.goals === 0)).toBe(
      true,
    );
  });
});
