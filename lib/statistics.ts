export type MatchEventType = 'goal' | 'yellow-card' | 'red-card';
export type OwnGoalSide = 'none' | 'goldgetters' | 'opponent';

export type StatisticsScope = {
  matchId?: string | number | null;
  seasonId?: string | number | null;
  leagueId?: string | number | null;
  matchType?: string | null;
};

export type StatisticsFilter = {
  matchIds?: readonly (string | number)[];
  seasonId?: string | number;
  leagueId?: string | number;
  matchType?: string;
};

export type MatchEventStat = StatisticsScope & {
  eventType: MatchEventType;
  ownGoal?: OwnGoalSide;
  playerId?: string | number | null;
  assistPlayerId?: string | number | null;
};

export type AppearanceStat = StatisticsScope & {
  playerId: string | number;
  teamId?: string | number | null;
  actualAttendance?: boolean;
};

export type PlayerStatistics = {
  appearances: number;
  goals: number;
  assists: number;
  yellowCards: number;
  redCards: number;
  ownGoals: number;
};

export type TeamStatistics = {
  goals: number;
  assists: number;
  ownGoalsFor: number;
  ownGoalsAgainst: number;
  totalGoalsFor: number;
  yellowCards: number;
  redCards: number;
};

export type RawDrupalMatchEvent = {
  eventType?: string | null;
  player1?: string | number | null;
  player2?: string | number | null;
};

export type RelationInput =
  string | number | { id?: string | number | null } | null | undefined;

export type MatchEventRecordInput = {
  eventType: MatchEventType;
  ownGoal?: OwnGoalSide | null;
  player?: RelationInput;
  assistPlayer?: RelationInput;
};

export type MatchRecordForStats = {
  id?: string | number | null;
  season?: RelationInput;
  league?:
    | string
    | number
    | { id?: string | number | null; type?: string | null }
    | null;
  appearances?: readonly RelationInput[] | null;
  events?: readonly MatchEventRecordInput[] | null;
};

export type MatchStatisticsSummary = {
  players: Map<string | number, PlayerStatistics>;
  team: TeamStatistics;
};

const DRUPAL_UNKNOWN_PLAYER_SENTINEL = -1;
const DRUPAL_GOLDGETTERS_OWN_GOAL_SENTINEL = -2;
const DRUPAL_OPPONENT_OWN_GOAL_SENTINEL = -3;

const emptyPlayerStats = (): PlayerStatistics => ({
  appearances: 0,
  goals: 0,
  assists: 0,
  yellowCards: 0,
  redCards: 0,
  ownGoals: 0,
});

const emptyTeamStats = (): TeamStatistics => ({
  goals: 0,
  assists: 0,
  ownGoalsFor: 0,
  ownGoalsAgainst: 0,
  totalGoalsFor: 0,
  yellowCards: 0,
  redCards: 0,
});

const hasId = (
  value: string | number | null | undefined,
): value is string | number =>
  value !== null && value !== undefined && value !== '';

const updatePlayer = (
  stats: Map<string | number, PlayerStatistics>,
  playerId: string | number,
  update: (current: PlayerStatistics) => PlayerStatistics,
): Map<string | number, PlayerStatistics> =>
  new Map([
    ...stats,
    [playerId, update(stats.get(playerId) ?? emptyPlayerStats())],
  ]);

const matchesFilter = (
  scope: StatisticsScope,
  filter?: StatisticsFilter,
  matchIdSet?: Set<string | number>,
): boolean => {
  if (!filter) {
    return true;
  }

  if (filter.seasonId !== undefined && scope.seasonId !== filter.seasonId) {
    return false;
  }

  if (filter.leagueId !== undefined && scope.leagueId !== filter.leagueId) {
    return false;
  }

  if (filter.matchType !== undefined && scope.matchType !== filter.matchType) {
    return false;
  }

  if (
    matchIdSet !== undefined &&
    (!hasId(scope.matchId) || !matchIdSet.has(scope.matchId))
  ) {
    return false;
  }

  return true;
};

const normalizeEventType = (rawType?: string | null): MatchEventType => {
  const normalized = rawType?.trim() ?? '';
  if (normalized === '' || normalized === 'goal') {
    return 'goal';
  }
  if (normalized === 'yellow-card' || normalized === 'red-card') {
    return normalized;
  }

  throw new Error(`Unsupported Drupal match event type: ${normalized}`);
};

const toNumericSentinel = (
  value: string | number | null | undefined,
): number | null => {
  if (typeof value === 'number') {
    return value;
  }
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (trimmed === '') {
      return null;
    }
    const parsed = Number(trimmed);
    return Number.isInteger(parsed) ? parsed : null;
  }

  return null;
};

export function normalizeDrupalMatchEvent(
  input: RawDrupalMatchEvent,
): MatchEventStat {
  const eventType = normalizeEventType(input.eventType);
  const player1Sentinel = toNumericSentinel(input.player1);

  const resolveOwnGoal = (): OwnGoalSide => {
    if (eventType !== 'goal') {
      return 'none';
    }
    if (player1Sentinel === DRUPAL_GOLDGETTERS_OWN_GOAL_SENTINEL) {
      return 'goldgetters';
    }
    if (player1Sentinel === DRUPAL_OPPONENT_OWN_GOAL_SENTINEL) {
      return 'opponent';
    }
    return 'none';
  };

  const ownGoal = resolveOwnGoal();
  const isSentinelPlayer1 =
    player1Sentinel === DRUPAL_UNKNOWN_PLAYER_SENTINEL ||
    player1Sentinel === DRUPAL_GOLDGETTERS_OWN_GOAL_SENTINEL ||
    player1Sentinel === DRUPAL_OPPONENT_OWN_GOAL_SENTINEL;

  const playerId =
    !hasId(input.player1) || isSentinelPlayer1 ? null : input.player1;

  const player2Sentinel = toNumericSentinel(input.player2);
  const canHaveAssist = eventType === 'goal' && ownGoal !== 'goldgetters';
  const assistPlayerId =
    !canHaveAssist ||
    !hasId(input.player2) ||
    player2Sentinel === DRUPAL_UNKNOWN_PLAYER_SENTINEL
      ? null
      : input.player2;

  return {
    eventType,
    ownGoal,
    playerId,
    assistPlayerId,
  };
}

export function derivePlayerStatistics(
  appearances: readonly AppearanceStat[],
  events: readonly MatchEventStat[],
  filter?: StatisticsFilter,
): Map<string | number, PlayerStatistics> {
  const matchIdSet = filter?.matchIds ? new Set(filter.matchIds) : undefined;

  const appearanceStats = appearances
    .filter((appearance) => matchesFilter(appearance, filter, matchIdSet))
    .reduce(
      (stats, appearance) =>
        appearance.actualAttendance === false
          ? stats
          : updatePlayer(stats, appearance.playerId, (current) => ({
              ...current,
              appearances: current.appearances + 1,
            })),
      new Map<string | number, PlayerStatistics>(),
    );

  return events
    .filter((event) => matchesFilter(event, filter, matchIdSet))
    .reduce((stats, event) => {
      const ownGoal = event.ownGoal ?? 'none';

      if (event.eventType !== 'goal') {
        if (!hasId(event.playerId)) {
          return stats;
        }
        return updatePlayer(stats, event.playerId, (current) => ({
          ...current,
          yellowCards:
            current.yellowCards + (event.eventType === 'yellow-card' ? 1 : 0),
          redCards: current.redCards + (event.eventType === 'red-card' ? 1 : 0),
        }));
      }

      if (ownGoal === 'opponent') {
        if (!hasId(event.assistPlayerId)) {
          return stats;
        }
        return updatePlayer(stats, event.assistPlayerId, (current) => ({
          ...current,
          assists: current.assists + 1,
        }));
      }

      if (ownGoal === 'goldgetters') {
        if (!hasId(event.playerId)) {
          return stats;
        }
        return updatePlayer(stats, event.playerId, (current) => ({
          ...current,
          ownGoals: current.ownGoals + 1,
        }));
      }

      const afterScorer = hasId(event.playerId)
        ? updatePlayer(stats, event.playerId, (current) => ({
            ...current,
            goals: current.goals + 1,
          }))
        : stats;

      if (!hasId(event.assistPlayerId)) {
        return afterScorer;
      }

      return updatePlayer(afterScorer, event.assistPlayerId, (current) => ({
        ...current,
        assists: current.assists + 1,
      }));
    }, appearanceStats);
}

export function deriveTeamTotals(
  events: readonly MatchEventStat[],
  filter?: StatisticsFilter,
): TeamStatistics {
  const matchIdSet = filter?.matchIds ? new Set(filter.matchIds) : undefined;

  return events
    .filter((event) => matchesFilter(event, filter, matchIdSet))
    .reduce((totals, event) => {
      const ownGoal = event.ownGoal ?? 'none';

      if (event.eventType === 'yellow-card') {
        return { ...totals, yellowCards: totals.yellowCards + 1 };
      }

      if (event.eventType === 'red-card') {
        return { ...totals, redCards: totals.redCards + 1 };
      }

      if (ownGoal === 'goldgetters') {
        return { ...totals, ownGoalsAgainst: totals.ownGoalsAgainst + 1 };
      }

      if (ownGoal === 'opponent') {
        return {
          ...totals,
          assists: totals.assists + (hasId(event.assistPlayerId) ? 1 : 0),
          ownGoalsFor: totals.ownGoalsFor + 1,
          totalGoalsFor: totals.totalGoalsFor + 1,
        };
      }

      return {
        ...totals,
        goals: totals.goals + 1,
        assists: totals.assists + (hasId(event.assistPlayerId) ? 1 : 0),
        totalGoalsFor: totals.totalGoalsFor + 1,
      };
    }, emptyTeamStats());
}

const resolveRelationId = (value: RelationInput): string | number | null => {
  if (typeof value === 'string' || typeof value === 'number') {
    return hasId(value) ? value : null;
  }

  if (typeof value === 'object' && value !== null && 'id' in value) {
    return hasId(value.id) ? value.id : null;
  }

  return null;
};

const extractMatchScope = (match: MatchRecordForStats): StatisticsScope => ({
  matchId: hasId(match.id) ? match.id : null,
  seasonId: resolveRelationId(match.season),
  leagueId: resolveRelationId(match.league),
  matchType:
    typeof match.league === 'object' && match.league !== null
      ? (match.league.type ?? null)
      : null,
});

export function deriveStatisticsFromMatches(
  matches: readonly MatchRecordForStats[],
  filter?: StatisticsFilter,
): MatchStatisticsSummary {
  const appearances: AppearanceStat[] = matches.flatMap((match) => {
    const scope = extractMatchScope(match);
    const uniquePlayerIds = Array.from(
      new Set((match.appearances ?? []).map(resolveRelationId).filter(hasId)),
    );

    return uniquePlayerIds.map((playerId) => ({
      ...scope,
      playerId,
    }));
  });

  const events: MatchEventStat[] = matches.flatMap((match) => {
    const scope = extractMatchScope(match);

    return (match.events ?? []).map((event) => ({
      ...scope,
      eventType: event.eventType,
      ownGoal: event.ownGoal ?? 'none',
      playerId: resolveRelationId(event.player),
      assistPlayerId: resolveRelationId(event.assistPlayer),
    }));
  });

  return {
    players: derivePlayerStatistics(appearances, events, filter),
    team: deriveTeamTotals(events, filter),
  };
}
