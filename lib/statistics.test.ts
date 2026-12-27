import { describe, expect, it } from 'vitest';
import {
  buildOpponentStatsHref,
  buildPublicTeamHref,
  derivePlayerStatistics,
  deriveStatisticsFromMatches,
  deriveTeamTotals,
  normalizeDrupalMatchEvent,
} from '@/lib/statistics';

const playerOneId = 1;
const playerTwoId = 2;
const playerThreeId = 3;
const matchTenId = 10;

describe('statistics derivation', () => {
  it('derives appearances, goals, assists, cards, and own goals per player', () => {
    const stats = derivePlayerStatistics(
      [
        { playerId: playerOneId },
        { playerId: playerTwoId, actualAttendance: false },
        { playerId: playerTwoId },
      ],
      [
        {
          eventType: 'goal',
          playerId: playerOneId,
          assistPlayerId: playerTwoId,
        },
        { eventType: 'yellow-card', playerId: playerTwoId },
        { eventType: 'red-card', playerId: playerOneId },
        { eventType: 'goal', playerId: playerOneId, ownGoal: 'goldgetters' },
        {
          eventType: 'goal',
          playerId: playerTwoId,
          ownGoal: 'opponent',
          assistPlayerId: playerThreeId,
        },
        { eventType: 'goal', playerId: null, assistPlayerId: playerThreeId },
      ],
    );

    expect(stats.get(playerOneId)).toEqual({
      appearances: 1,
      goals: 1,
      assists: 0,
      yellowCards: 0,
      redCards: 1,
      ownGoals: 1,
    });
    expect(stats.get(playerTwoId)).toEqual({
      appearances: 1,
      goals: 0,
      assists: 1,
      yellowCards: 1,
      redCards: 0,
      ownGoals: 0,
    });
    expect(stats.get(playerThreeId)).toEqual({
      appearances: 0,
      goals: 0,
      assists: 2,
      yellowCards: 0,
      redCards: 0,
      ownGoals: 0,
    });
  });

  it('derives team totals with separate own goals for and against', () => {
    expect(
      deriveTeamTotals([
        {
          eventType: 'goal',
          playerId: playerOneId,
          assistPlayerId: playerTwoId,
        },
        { eventType: 'goal', playerId: null, assistPlayerId: playerThreeId },
        { eventType: 'yellow-card', playerId: playerOneId },
        { eventType: 'red-card', playerId: playerTwoId },
        { eventType: 'goal', playerId: playerOneId, ownGoal: 'goldgetters' },
        {
          eventType: 'goal',
          playerId: null,
          ownGoal: 'opponent',
          assistPlayerId: playerThreeId,
        },
      ]),
    ).toEqual({
      goals: 2,
      assists: 3,
      ownGoalsFor: 1,
      ownGoalsAgainst: 1,
      totalGoalsFor: 3,
      yellowCards: 1,
      redCards: 1,
    });
  });

  it('filters player and team statistics by season, league, matchType, and matchIds', () => {
    const appearances = [
      {
        playerId: playerOneId,
        matchId: matchTenId,
        seasonId: 's1',
        leagueId: 'l1',
        matchType: 'competition',
      },
      {
        playerId: playerOneId,
        matchId: 11,
        seasonId: 's1',
        leagueId: 'l2',
        matchType: 'cup',
      },
      {
        playerId: playerOneId,
        matchId: 12,
        seasonId: 's2',
        leagueId: 'l1',
        matchType: 'competition',
      },
    ];
    const events = [
      {
        eventType: 'goal' as const,
        playerId: playerOneId,
        assistPlayerId: playerTwoId,
        matchId: matchTenId,
        seasonId: 's1',
        leagueId: 'l1',
        matchType: 'competition',
      },
      {
        eventType: 'yellow-card' as const,
        playerId: playerOneId,
        matchId: 11,
        seasonId: 's1',
        leagueId: 'l2',
        matchType: 'cup',
      },
      {
        eventType: 'goal' as const,
        playerId: playerOneId,
        matchId: 12,
        seasonId: 's2',
        leagueId: 'l1',
        matchType: 'competition',
      },
    ];

    const filteredPlayers = derivePlayerStatistics(appearances, events, {
      seasonId: 's1',
      leagueId: 'l1',
      matchType: 'competition',
      matchIds: [matchTenId],
    });
    expect(filteredPlayers.get(playerOneId)).toEqual({
      appearances: 1,
      goals: 1,
      assists: 0,
      yellowCards: 0,
      redCards: 0,
      ownGoals: 0,
    });
    expect(filteredPlayers.get(playerTwoId)).toEqual({
      appearances: 0,
      goals: 0,
      assists: 1,
      yellowCards: 0,
      redCards: 0,
      ownGoals: 0,
    });

    expect(
      deriveTeamTotals(events, {
        seasonId: 's1',
        matchType: 'cup',
      }),
    ).toEqual({
      goals: 0,
      assists: 0,
      ownGoalsFor: 0,
      ownGoalsAgainst: 0,
      totalGoalsFor: 0,
      yellowCards: 1,
      redCards: 0,
    });
  });

  it('normalizes legacy Drupal wedstrijdverloop sentinel values', () => {
    expect(
      normalizeDrupalMatchEvent({
        eventType: '',
        player1: 7,
        player2: 9,
      }),
    ).toEqual({
      eventType: 'goal',
      ownGoal: 'none',
      playerId: 7,
      assistPlayerId: 9,
    });

    expect(
      normalizeDrupalMatchEvent({
        eventType: undefined,
        player1: -1,
        player2: -1,
      }),
    ).toEqual({
      eventType: 'goal',
      ownGoal: 'none',
      playerId: null,
      assistPlayerId: null,
    });

    expect(
      normalizeDrupalMatchEvent({
        eventType: 'goal',
        player1: -2,
        player2: 9,
      }),
    ).toEqual({
      eventType: 'goal',
      ownGoal: 'goldgetters',
      playerId: null,
      assistPlayerId: null,
    });

    expect(
      normalizeDrupalMatchEvent({
        eventType: 'goal',
        player1: -3,
        player2: 9,
      }),
    ).toEqual({
      eventType: 'goal',
      ownGoal: 'opponent',
      playerId: null,
      assistPlayerId: 9,
    });

    expect(
      normalizeDrupalMatchEvent({
        eventType: 'goal',
        player1: -3,
        player2: -1,
      }),
    ).toEqual({
      eventType: 'goal',
      ownGoal: 'opponent',
      playerId: null,
      assistPlayerId: null,
    });

    expect(
      normalizeDrupalMatchEvent({
        eventType: 'yellow-card',
        player1: 4,
        player2: 9,
      }),
    ).toEqual({
      eventType: 'yellow-card',
      ownGoal: 'none',
      playerId: 4,
      assistPlayerId: null,
    });
  });

  it('derives player and team statistics directly from match documents', () => {
    const matches = [
      {
        id: matchTenId,
        season: 's1',
        league: { id: 'l1', type: 'competition' },
        appearances: [playerOneId, { id: playerTwoId }, playerOneId],
        events: [
          {
            eventType: 'goal' as const,
            ownGoal: 'none' as const,
            player: playerOneId,
            assistPlayer: { id: playerTwoId },
          },
          {
            eventType: 'goal' as const,
            ownGoal: 'opponent' as const,
            player: null,
            assistPlayer: playerThreeId,
          },
        ],
      },
      {
        id: 11,
        season: { id: 's1' },
        league: { id: 'l2', type: 'cup' },
        appearances: [playerOneId],
        events: [
          {
            eventType: 'goal' as const,
            ownGoal: 'goldgetters' as const,
            player: playerOneId,
            assistPlayer: null,
          },
          {
            eventType: 'yellow-card' as const,
            ownGoal: 'none' as const,
            player: playerOneId,
          },
        ],
      },
    ];

    const summary = deriveStatisticsFromMatches(matches);
    expect(summary.players.get(playerOneId)).toEqual({
      appearances: 2,
      goals: 1,
      assists: 0,
      yellowCards: 1,
      redCards: 0,
      ownGoals: 1,
    });
    expect(summary.players.get(playerTwoId)).toEqual({
      appearances: 1,
      goals: 0,
      assists: 1,
      yellowCards: 0,
      redCards: 0,
      ownGoals: 0,
    });
    expect(summary.players.get(playerThreeId)).toEqual({
      appearances: 1,
      goals: 0,
      assists: 1,
      yellowCards: 0,
      redCards: 0,
      ownGoals: 0,
    });
    expect(summary.team).toEqual({
      goals: 1,
      assists: 2,
      ownGoalsFor: 1,
      ownGoalsAgainst: 1,
      totalGoalsFor: 2,
      yellowCards: 1,
      redCards: 0,
    });

    const filtered = deriveStatisticsFromMatches(matches, {
      seasonId: 's1',
      leagueId: 'l1',
      matchType: 'competition',
      matchIds: [matchTenId],
    });
    expect(filtered.players.get(playerOneId)).toEqual({
      appearances: 1,
      goals: 1,
      assists: 0,
      yellowCards: 0,
      redCards: 0,
      ownGoals: 0,
    });
    expect(filtered.team).toEqual({
      goals: 1,
      assists: 2,
      ownGoalsFor: 1,
      ownGoalsAgainst: 0,
      totalGoalsFor: 2,
      yellowCards: 0,
      redCards: 0,
    });
  });

  it('builds canonical team and opponent statistics hrefs', () => {
    expect(buildOpponentStatsHref({ id: '42', slug: 'fc-test' })).toBe(
      '/statistieken/tegenstanders/fc-test',
    );
    expect(buildOpponentStatsHref({ id: '42', slug: '   ' })).toBe(
      '/statistieken/tegenstanders/42',
    );
    expect(
      buildPublicTeamHref({
        name: 'ZVC Goldgetters',
        id: '2',
        slug: 'zvc-goldgetters',
      }),
    ).toBe('/team');
    expect(
      buildPublicTeamHref({
        name: 'Onbekend',
        id: '2',
        slug: 'goldgetters',
      }),
    ).toBe('/team');
    expect(
      buildPublicTeamHref({
        name: 'FC Test',
        id: '42',
        slug: 'fc-test',
      }),
    ).toBe('/statistieken/tegenstanders/fc-test');
    expect(buildPublicTeamHref({ name: 'FC Test', id: '42' })).toBe(
      '/statistieken/tegenstanders/42',
    );
    expect(buildPublicTeamHref({ name: 'FC Test' })).toBeNull();
  });
});
