import { aggregateAssistPairs } from './assist-pairs';
import { isGoldgettersTeam } from './matches';
import { extractRelationId } from './value-normalization';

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
  const id = extractRelationId(value);
  return hasId(id) ? id : null;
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

const extractEventParticipantIds = (
  events: readonly MatchEventRecordInput[] | null | undefined,
): (string | number)[] =>
  (events ?? []).flatMap((event) => {
    const ownGoal = event.ownGoal ?? 'none';
    const playerId =
      ownGoal !== 'opponent' ? resolveRelationId(event.player) : null;
    const assistPlayerId = resolveRelationId(event.assistPlayer);

    return [playerId, assistPlayerId].filter(hasId);
  });

export function deriveStatisticsFromMatches(
  matches: readonly MatchRecordForStats[],
  filter?: StatisticsFilter,
): MatchStatisticsSummary {
  const appearances: AppearanceStat[] = matches.flatMap((match) => {
    const scope = extractMatchScope(match);
    const uniquePlayerIds = Array.from(
      new Set([
        ...(match.appearances ?? []).map(resolveRelationId).filter(hasId),
        ...extractEventParticipantIds(match.events),
      ]),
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

export type PublicSeasonOption = {
  id: string | number;
  name: string;
};

export type PublicPlayerStatsRow = {
  playerId: string | number;
  playerName: string;
  shirtNumber: number | null;
  appearances: number;
  goals: number;
  assists: number;
  yellowCards: number;
  redCards: number;
  ownGoals: number;
};

export type MatchOutcomeSummary = {
  matchCount: number;
  wins: number;
  draws: number;
  losses: number;
  goalsFor: number;
  goalsAgainst: number;
};

export type GoalMinuteBucket = {
  label: string;
  scored: number;
  scoredRegular: number;
  scoredOwnGoal: number;
  conceded: number;
  concededRegular: number;
  concededOwnGoal: number;
};

export type PublicVenueStatsRow = {
  venueId: string | number;
  venueName: string;
  matchCount: number;
  wins: number;
  draws: number;
  losses: number;
  goalsFor: number;
  goalsAgainst: number;
  lastPlayedAt: string | null;
};

export type PublicAssistPairRow = {
  passerId: string;
  passerName: string;
  passerPhoto?: { src: string; alt: string } | null;
  scorerId: string;
  scorerName: string;
  scorerPhoto?: { src: string; alt: string } | null;
  count: number;
};

export type PublicStatisticsData = {
  seasons: PublicSeasonOption[];
  selectedSeasonId: string | null;
  divisionName: string | null;
  matchCount: number;
  team: TeamStatistics;
  players: PublicPlayerStatsRow[];
  playersByCategory: {
    competition: PublicPlayerStatsRow[];
    friendly: PublicPlayerStatsRow[];
  };
  results: {
    competition: MatchOutcomeSummary;
    friendly: MatchOutcomeSummary;
  };
  goalMinutes: GoalMinuteBucket[];
  goalMinutesByCategory: {
    competition: GoalMinuteBucket[];
    friendly: GoalMinuteBucket[];
  };
  venues: PublicVenueStatsRow[];
  venuesByCategory: {
    competition: PublicVenueStatsRow[];
    friendly: PublicVenueStatsRow[];
  };
  assistPairsByCategory?: {
    competition: PublicAssistPairRow[];
    friendly: PublicAssistPairRow[];
  };
};

export type MatchCategory = 'competition' | 'friendly';

export type MinuteGoalKind =
  'scoredRegular' | 'scoredOwnGoal' | 'concededRegular' | 'concededOwnGoal';

export type EnrichedMatchRecord = MatchRecordForStats & {
  category: MatchCategory;
  leagueId: string | null;
  venueId: string | null;
  date: string | null;
  homeTeamId: string | null;
  awayTeamId: string | null;
  homeScore: number | null;
  awayScore: number | null;
  minuteGoals: { minute: number; kind: MinuteGoalKind }[];
};

const GOAL_MINUTE_BUCKETS: readonly {
  label: string;
  min: number;
  max: number;
}[] = [
  { label: "0-10'", min: 0, max: 10 },
  { label: "11-20'", min: 11, max: 20 },
  { label: "21-30'", min: 21, max: 30 },
  { label: "31-40'", min: 31, max: 40 },
  { label: "41-50'", min: 41, max: 50 },
  { label: "51+'", min: 51, max: Number.POSITIVE_INFINITY },
];

function comparePlayerRows(
  first: PublicPlayerStatsRow,
  second: PublicPlayerStatsRow,
): number {
  if (first.goals !== second.goals) {
    return second.goals - first.goals;
  }
  if (first.assists !== second.assists) {
    return second.assists - first.assists;
  }
  if (first.appearances !== second.appearances) {
    return second.appearances - first.appearances;
  }
  return first.playerName.localeCompare(second.playerName, 'nl-BE');
}

export function classifyLeagueType(type: string | null): MatchCategory {
  const normalized = type?.trim().toLowerCase() ?? '';
  if (normalized === 'friendly' || normalized === 'vriendschappelijk') {
    return 'friendly';
  }
  return 'competition';
}

export function buildOpponentStatsHref(opponent: {
  id: string;
  slug?: string | null;
}): string {
  const segment = opponent.slug?.trim() || opponent.id;
  return `/statistieken/tegenstanders/${encodeURIComponent(segment)}`;
}

export function buildPublicTeamHref(team: {
  name: string | null;
  id?: string | null;
  slug?: string | null;
}): string | null {
  const slug = team.slug?.trim() || null;
  if (isGoldgettersTeam(team.name, slug)) {
    return '/team';
  }
  const id = team.id?.trim() || null;
  if (slug || id) {
    return buildOpponentStatsHref({ id: id ?? '', slug });
  }
  return null;
}

export function mapSummaryPlayers(
  summaryPlayers: ReturnType<typeof deriveStatisticsFromMatches>['players'],
  playerMetaById: Map<string, { name: string; shirtNumber: number | null }>,
): PublicPlayerStatsRow[] {
  return Array.from(summaryPlayers.entries())
    .flatMap(([playerId, stats]) => {
      const meta = playerMetaById.get(String(playerId));
      if (!meta) {
        return [];
      }
      return [
        {
          playerId,
          playerName: meta.name,
          shirtNumber: meta.shirtNumber,
          appearances: stats.appearances,
          goals: stats.goals,
          assists: stats.assists,
          yellowCards: stats.yellowCards,
          redCards: stats.redCards,
          ownGoals: stats.ownGoals,
        },
      ];
    })
    .toSorted(comparePlayerRows);
}

function resolveGoldgettersScore(
  match: EnrichedMatchRecord,
  goldgettersTeamIds: ReadonlySet<string>,
): { goalsFor: number; goalsAgainst: number } | null {
  if (match.homeScore === null || match.awayScore === null) {
    return null;
  }

  const isHome =
    match.homeTeamId !== null && goldgettersTeamIds.has(match.homeTeamId);
  const isAway =
    match.awayTeamId !== null && goldgettersTeamIds.has(match.awayTeamId);

  if (!isHome && !isAway) {
    return null;
  }

  return {
    goalsFor: isHome ? match.homeScore : match.awayScore,
    goalsAgainst: isHome ? match.awayScore : match.homeScore,
  };
}

export function computeResultsSummary(
  matches: readonly EnrichedMatchRecord[],
  category: MatchCategory,
  goldgettersTeamIds: ReadonlySet<string>,
): MatchOutcomeSummary {
  return matches
    .filter((match) => match.category === category)
    .reduce<MatchOutcomeSummary>(
      (summary, match) => {
        const nextBase = { ...summary, matchCount: summary.matchCount + 1 };
        const score = resolveGoldgettersScore(match, goldgettersTeamIds);
        if (!score) {
          return nextBase;
        }

        const withGoals = {
          ...nextBase,
          goalsFor: nextBase.goalsFor + score.goalsFor,
          goalsAgainst: nextBase.goalsAgainst + score.goalsAgainst,
        };

        if (score.goalsFor > score.goalsAgainst) {
          return { ...withGoals, wins: withGoals.wins + 1 };
        }
        if (score.goalsFor === score.goalsAgainst) {
          return { ...withGoals, draws: withGoals.draws + 1 };
        }
        return { ...withGoals, losses: withGoals.losses + 1 };
      },
      {
        matchCount: 0,
        wins: 0,
        draws: 0,
        losses: 0,
        goalsFor: 0,
        goalsAgainst: 0,
      },
    );
}

function compareVenueRows(
  first: PublicVenueStatsRow,
  second: PublicVenueStatsRow,
): number {
  if (first.matchCount !== second.matchCount) {
    return second.matchCount - first.matchCount;
  }
  if (first.wins !== second.wins) {
    return second.wins - first.wins;
  }
  const firstDiff = first.goalsFor - first.goalsAgainst;
  const secondDiff = second.goalsFor - second.goalsAgainst;
  if (firstDiff !== secondDiff) {
    return secondDiff - firstDiff;
  }
  return first.venueName.localeCompare(second.venueName, 'nl-BE');
}

function aggregateVenueRow(
  matches: readonly EnrichedMatchRecord[],
  meta: { id: string | number; name: string },
  goldgettersTeamIds: ReadonlySet<string>,
): PublicVenueStatsRow {
  return matches.reduce<PublicVenueStatsRow>(
    (acc, match) => {
      const lastPlayedAt =
        match.date !== null &&
        (acc.lastPlayedAt === null || match.date > acc.lastPlayedAt)
          ? match.date
          : acc.lastPlayedAt;

      const score = resolveGoldgettersScore(match, goldgettersTeamIds);
      if (!score) {
        return {
          ...acc,
          matchCount: acc.matchCount + 1,
          lastPlayedAt,
        };
      }

      return {
        ...acc,
        matchCount: acc.matchCount + 1,
        wins: acc.wins + (score.goalsFor > score.goalsAgainst ? 1 : 0),
        draws: acc.draws + (score.goalsFor === score.goalsAgainst ? 1 : 0),
        losses: acc.losses + (score.goalsFor < score.goalsAgainst ? 1 : 0),
        goalsFor: acc.goalsFor + score.goalsFor,
        goalsAgainst: acc.goalsAgainst + score.goalsAgainst,
        lastPlayedAt,
      };
    },
    {
      venueId: meta.id,
      venueName: meta.name,
      matchCount: 0,
      wins: 0,
      draws: 0,
      losses: 0,
      goalsFor: 0,
      goalsAgainst: 0,
      lastPlayedAt: null,
    },
  );
}

export function computeVenueStats(
  matches: readonly EnrichedMatchRecord[],
  venueMetaById: ReadonlyMap<string, { id: string | number; name: string }>,
  goldgettersTeamIds: ReadonlySet<string>,
): PublicVenueStatsRow[] {
  return Array.from(venueMetaById.entries())
    .flatMap(([venueId, meta]) => {
      const venueMatches = matches.filter((match) => match.venueId === venueId);
      return venueMatches.length > 0
        ? [aggregateVenueRow(venueMatches, meta, goldgettersTeamIds)]
        : [];
    })
    .toSorted(compareVenueRows);
}

export function computeAssistPairsForMatches(
  matches: readonly EnrichedMatchRecord[],
  playerMetaById: ReadonlyMap<
    string,
    {
      name: string;
      photo?: { src: string; alt: string } | null;
    }
  >,
): PublicAssistPairRow[] {
  const events = matches.flatMap((match) =>
    (match.events ?? []).map((event) => ({
      eventType: event.eventType,
      ownGoal: event.ownGoal,
      playerId: extractRelationId(event.player),
      assistPlayerId: extractRelationId(event.assistPlayer),
    })),
  );

  return aggregateAssistPairs(events)
    .flatMap((pair) => {
      const passer = playerMetaById.get(pair.passerId);
      const scorer = playerMetaById.get(pair.scorerId);
      if (!passer || !scorer) {
        return [];
      }
      return [
        {
          passerId: pair.passerId,
          passerName: passer.name,
          passerPhoto: passer.photo ?? null,
          scorerId: pair.scorerId,
          scorerName: scorer.name,
          scorerPhoto: scorer.photo ?? null,
          count: pair.count,
        },
      ];
    })
    .toSorted(
      (first, second) =>
        second.count - first.count ||
        first.passerName.localeCompare(second.passerName, 'nl-BE') ||
        first.scorerName.localeCompare(second.scorerName, 'nl-BE'),
    );
}

export function computeGoalMinuteBuckets(
  matches: readonly EnrichedMatchRecord[],
): GoalMinuteBucket[] {
  const allMinuteGoals = matches.flatMap((match) => match.minuteGoals);
  if (allMinuteGoals.length === 0) {
    return [];
  }

  return GOAL_MINUTE_BUCKETS.map((bucket) => {
    const inBucket = allMinuteGoals.filter(
      (goal) => goal.minute >= bucket.min && goal.minute <= bucket.max,
    );
    const scoredRegular = inBucket.filter(
      (goal) => goal.kind === 'scoredRegular',
    ).length;
    const scoredOwnGoal = inBucket.filter(
      (goal) => goal.kind === 'scoredOwnGoal',
    ).length;
    const concededRegular = inBucket.filter(
      (goal) => goal.kind === 'concededRegular',
    ).length;
    const concededOwnGoal = inBucket.filter(
      (goal) => goal.kind === 'concededOwnGoal',
    ).length;
    return {
      label: bucket.label,
      scored: scoredRegular + scoredOwnGoal,
      scoredRegular,
      scoredOwnGoal,
      conceded: concededRegular + concededOwnGoal,
      concededRegular,
      concededOwnGoal,
    };
  });
}
