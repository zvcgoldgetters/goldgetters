import {
  aggregateAssistPairs,
  getPlayerAssistPartners,
  type AssistEventInput,
  type PlayerAssistPartner,
} from '@/lib/assist-pairs';
import { isGoldgettersTeam } from '@/lib/statistics';

export type PlayerStatCategory = 'competition' | 'friendly';

export type PlayerGoalTimingBucket = {
  label: string;
  goals: number;
};

export type PlayerAssistPartnerRow = PlayerAssistPartner & {
  /** Total assists received by the viewed player across all matches in this category. */
  playerReceivedTotal: number;
  /** Total assists received by this partner across all matches in this category. */
  partnerReceivedTotal: number;
  /** % of the viewed player's received assists that came from this partner ("Assist van"). */
  assistedByPct: number;
  /** % of this partner's received assists that came from the viewed player ("Assist aan"). */
  assistsGivenPct: number;
};

export type PlayerTotals = {
  matches: number;
  goals: number;
  assists: number;
  yellowCards: number;
  redCards: number;
  wins: number;
  draws: number;
  losses: number;
  teamGoalsPlayed: number;
  goalsPerMatch: number;
  assistsPerMatch: number;
  teamGoalSharePct: number | null;
  teamAssistSharePct: number | null;
};

export type PlayerSeasonRow = {
  seasonId: string;
  seasonName: string;
  matches: number;
  goals: number;
  assists: number;
  yellowCards: number;
  redCards: number;
  wins: number;
  draws: number;
  losses: number;
  teamGoalsPlayed: number;
  goalsPerMatch: number;
  assistsPerMatch: number;
  teamGoalSharePct: number | null;
  teamAssistSharePct: number | null;
};

export type PlayerMatchRow = {
  matchId: string;
  date: string;
  seasonName: string | null;
  leagueName: string | null;
  homeTeamName: string;
  awayTeamName: string;
  homeScore: number | null;
  awayScore: number | null;
  outcome: 'W' | 'G' | 'V' | null;
  goals: number;
  assists: number;
  teamGoals: number;
  teamGoalSharePct: number | null;
  yellowCards: number;
  redCards: number;
};

export function getMatchTeamGoalSharePct(
  match: Pick<
    PlayerMatchRow,
    'goals' | 'assists' | 'teamGoals' | 'teamGoalSharePct'
  >,
): number | null {
  if (
    typeof match.teamGoalSharePct === 'number' &&
    Number.isFinite(match.teamGoalSharePct)
  ) {
    return match.teamGoalSharePct;
  }
  if (
    Number.isFinite(match.goals) &&
    Number.isFinite(match.assists) &&
    Number.isFinite(match.teamGoals) &&
    match.teamGoals > 0
  ) {
    return Math.round(((match.goals + match.assists) / match.teamGoals) * 100);
  }
  return null;
}

export type PlayerCategoryStats = {
  totals: PlayerTotals;
  seasons: PlayerSeasonRow[];
  matches: PlayerMatchRow[];
  assistPartners: PlayerAssistPartnerRow[];
  goalTimingBuckets: PlayerGoalTimingBucket[];
};

export function createEmptyPlayerCategoryStats(): PlayerCategoryStats {
  return {
    totals: {
      matches: 0,
      goals: 0,
      assists: 0,
      yellowCards: 0,
      redCards: 0,
      wins: 0,
      draws: 0,
      losses: 0,
      teamGoalsPlayed: 0,
      goalsPerMatch: 0,
      assistsPerMatch: 0,
      teamGoalSharePct: null,
      teamAssistSharePct: null,
    },
    seasons: [],
    matches: [],
    assistPartners: [],
    goalTimingBuckets: [],
  };
}

export type PlayerLeagueInput = {
  name?: string | null;
  type?: string | null;
};

export type PlayerMatchEventInput = AssistEventInput & {
  minute: number | null;
};

export type PlayerMatchInput = {
  id: string;
  date: string;
  seasonId: string | null;
  seasonName: string | null;
  leagueName: string | null;
  leagueType: string | null;
  homeTeamName: string | null;
  homeTeamSlug: string | null;
  awayTeamName: string | null;
  awayTeamSlug: string | null;
  homeScore: number | null;
  awayScore: number | null;
  appearancePlayerIds: readonly string[];
  events: readonly PlayerMatchEventInput[];
};

const FIVE_MINUTE_BUCKETS: readonly {
  label: string;
  min: number;
  max: number;
}[] = [
  { label: "1-5'", min: 0, max: 5 },
  { label: "6-10'", min: 6, max: 10 },
  { label: "11-15'", min: 11, max: 15 },
  { label: "16-20'", min: 16, max: 20 },
  { label: "21-25'", min: 21, max: 25 },
  { label: "26-30'", min: 26, max: 30 },
  { label: "31-35'", min: 31, max: 35 },
  { label: "36-40'", min: 36, max: 40 },
  { label: "41-45'", min: 41, max: 45 },
  { label: "46-50'", min: 46, max: 50 },
  { label: "51-55'", min: 51, max: 55 },
  { label: "55+'", min: 56, max: Number.POSITIVE_INFINITY },
];

const PERCENT_SCALE = 100;

/**
 * Classifies a league into player-stat category.
 * Returns null for Training matches so they are excluded from player statistics.
 * Maps Liga Zemst / Beker Liga Zemst to competition, Vriendschappelijk / Tornooi to friendly.
 */
export function classifyPlayerStatLeague(
  league: PlayerLeagueInput,
): PlayerStatCategory | null {
  const normalizedType = league.type?.trim().toLowerCase() ?? '';
  const normalizedName = league.name?.trim().toLowerCase() ?? '';

  if (normalizedType === 'training' || normalizedName === 'training') {
    return null;
  }

  if (
    normalizedType === 'friendly' ||
    normalizedType === 'vriendschappelijk' ||
    normalizedType === 'tornooi' ||
    normalizedType === 'tournament' ||
    normalizedName === 'vriendschappelijk' ||
    normalizedName === 'tornooi'
  ) {
    return 'friendly';
  }

  return 'competition';
}

export function computePlayerMatchOutcome(
  match: Pick<
    PlayerMatchInput,
    | 'homeTeamName'
    | 'homeTeamSlug'
    | 'awayTeamName'
    | 'awayTeamSlug'
    | 'homeScore'
    | 'awayScore'
  >,
): 'W' | 'G' | 'V' | null {
  if (match.homeScore === null || match.awayScore === null) {
    return null;
  }
  if (match.homeScore === match.awayScore) {
    return 'G';
  }
  const homeGold = isGoldgettersTeam(match.homeTeamName, match.homeTeamSlug);
  const awayGold = isGoldgettersTeam(match.awayTeamName, match.awayTeamSlug);
  if (!homeGold && !awayGold) {
    return null;
  }
  const goldGoals = homeGold ? match.homeScore : match.awayScore;
  const oppGoals = homeGold ? match.awayScore : match.homeScore;
  return goldGoals > oppGoals ? 'W' : 'V';
}

export function buildGoalTimingBuckets(
  minutes: readonly number[],
): PlayerGoalTimingBucket[] {
  return FIVE_MINUTE_BUCKETS.map((bucket) => ({
    label: bucket.label,
    goals: minutes.filter(
      (minute) =>
        Number.isFinite(minute) && minute >= bucket.min && minute <= bucket.max,
    ).length,
  }));
}

function roundRatio(value: number, matches: number): number {
  if (matches <= 0) {
    return 0;
  }
  return Math.round((value / matches) * PERCENT_SCALE) / PERCENT_SCALE;
}

function computeSharePercent(value: number, total: number): number | null {
  if (total <= 0) {
    return null;
  }
  return Math.round((value / total) * PERCENT_SCALE);
}

function getTeamGoalsForMatch(match: PlayerMatchInput): number {
  const homeGold = isGoldgettersTeam(match.homeTeamName, match.homeTeamSlug);
  const awayGold = isGoldgettersTeam(match.awayTeamName, match.awayTeamSlug);
  if (homeGold && match.homeScore !== null) {
    return match.homeScore;
  }
  if (awayGold && match.awayScore !== null) {
    return match.awayScore;
  }
  return match.events.filter(
    (event) => event.eventType === 'goal' && event.ownGoal !== 'goldgetters',
  ).length;
}

type MatchEventTally = {
  participated: boolean;
  goals: number;
  assists: number;
  yellowCards: number;
  redCards: number;
  goalMinutes: readonly number[];
  assistEvents: readonly AssistEventInput[];
};

function normalizeRelationId(
  value: string | number | null | undefined,
): string | null {
  return value !== null && value !== undefined ? String(value) : null;
}

function applyGoalEvent(
  acc: MatchEventTally,
  event: PlayerMatchInput['events'][number],
  playerId: string,
): MatchEventTally {
  const isValidGoal = event.ownGoal !== 'goldgetters';
  const scored =
    isValidGoal && normalizeRelationId(event.playerId) === playerId;
  const assisted =
    isValidGoal && normalizeRelationId(event.assistPlayerId) === playerId;
  const hasValidMinute =
    scored && event.minute !== null && Number.isFinite(event.minute);

  return {
    ...acc,
    participated: acc.participated || scored || assisted,
    goals: acc.goals + (scored ? 1 : 0),
    assists: acc.assists + (assisted ? 1 : 0),
    goalMinutes:
      hasValidMinute && event.minute !== null
        ? [...acc.goalMinutes, event.minute]
        : acc.goalMinutes,
    assistEvents: isValidGoal ? [...acc.assistEvents, event] : acc.assistEvents,
  };
}

function tallyMatchEvents(
  match: PlayerMatchInput,
  playerId: string,
): MatchEventTally {
  const initial: MatchEventTally = {
    participated: match.appearancePlayerIds.includes(playerId),
    goals: 0,
    assists: 0,
    yellowCards: 0,
    redCards: 0,
    goalMinutes: [],
    assistEvents: [],
  };

  return match.events.reduce<MatchEventTally>((acc, event) => {
    if (event.eventType === 'goal') {
      return applyGoalEvent(acc, event, playerId);
    }

    const received = normalizeRelationId(event.playerId) === playerId;
    if (event.eventType === 'yellow-card') {
      return {
        ...acc,
        participated: acc.participated || received,
        yellowCards: acc.yellowCards + (received ? 1 : 0),
      };
    }

    return {
      ...acc,
      participated: acc.participated || received,
      redCards: acc.redCards + (received ? 1 : 0),
    };
  }, initial);
}

type CategoryAccumulator = {
  totals: Omit<
    PlayerTotals,
    | 'goalsPerMatch'
    | 'assistsPerMatch'
    | 'teamGoalSharePct'
    | 'teamAssistSharePct'
  >;
  seasonsById: Record<string, PlayerSeasonRow>;
  matches: readonly PlayerMatchRow[];
  goalMinutes: readonly number[];
};

const EMPTY_ACCUMULATOR: CategoryAccumulator = {
  totals: {
    matches: 0,
    goals: 0,
    assists: 0,
    yellowCards: 0,
    redCards: 0,
    wins: 0,
    draws: 0,
    losses: 0,
    teamGoalsPlayed: 0,
  },
  seasonsById: {},
  matches: [],
  goalMinutes: [],
};

function enrichAssistPartners(
  partners: readonly PlayerAssistPartner[],
  allPairs: readonly { passerId: string; scorerId: string; count: number }[],
  playerId: string,
): PlayerAssistPartnerRow[] {
  const receivedByScorer = allPairs.reduce<Record<string, number>>(
    (acc, pair) => ({
      ...acc,
      [pair.scorerId]: (acc[pair.scorerId] ?? 0) + pair.count,
    }),
    {},
  );
  const playerReceivedTotal = receivedByScorer[playerId] ?? 0;

  return partners.map((partner) => {
    const partnerReceivedTotal = receivedByScorer[partner.partnerId] ?? 0;
    return {
      ...partner,
      playerReceivedTotal,
      partnerReceivedTotal,
      assistedByPct:
        playerReceivedTotal > 0
          ? Math.round(
              (partner.assistedBy / playerReceivedTotal) * PERCENT_SCALE,
            )
          : 0,
      assistsGivenPct:
        partnerReceivedTotal > 0
          ? Math.round(
              (partner.assistsGiven / partnerReceivedTotal) * PERCENT_SCALE,
            )
          : 0,
    };
  });
}

export function derivePlayerCategoryStats(
  matches: readonly PlayerMatchInput[],
  playerId: string,
  playerNameById: ReadonlyMap<string, string>,
): PlayerCategoryStats {
  const allCategoryAssistEvents = matches.flatMap((match) =>
    match.events.filter(
      (event) => event.eventType === 'goal' && event.ownGoal !== 'goldgetters',
    ),
  );

  const acc = matches.reduce<CategoryAccumulator>((state, match) => {
    const tally = tallyMatchEvents(match, playerId);
    if (!tally.participated) {
      return state;
    }

    const outcome = computePlayerMatchOutcome(match);
    const winInc = outcome === 'W' ? 1 : 0;
    const drawInc = outcome === 'G' ? 1 : 0;
    const lossInc = outcome === 'V' ? 1 : 0;
    const teamGoalsForMatch = getTeamGoalsForMatch(match);

    const matchRow: PlayerMatchRow = {
      matchId: match.id,
      date: match.date,
      seasonName: match.seasonName,
      leagueName: match.leagueName,
      homeTeamName: match.homeTeamName ?? 'Thuisploeg',
      awayTeamName: match.awayTeamName ?? 'Bezoekers',
      homeScore: match.homeScore,
      awayScore: match.awayScore,
      outcome,
      goals: tally.goals,
      assists: tally.assists,
      teamGoals: teamGoalsForMatch,
      teamGoalSharePct: computeSharePercent(
        tally.goals + tally.assists,
        teamGoalsForMatch,
      ),
      yellowCards: tally.yellowCards,
      redCards: tally.redCards,
    };

    const seasonKey = match.seasonId ?? 'unknown';
    const existingSeason = state.seasonsById[seasonKey] ?? {
      seasonId: seasonKey,
      seasonName: match.seasonName ?? 'Onbekend seizoen',
      matches: 0,
      goals: 0,
      assists: 0,
      yellowCards: 0,
      redCards: 0,
      wins: 0,
      draws: 0,
      losses: 0,
      teamGoalsPlayed: 0,
      goalsPerMatch: 0,
      assistsPerMatch: 0,
      teamGoalSharePct: null,
      teamAssistSharePct: null,
    };

    const seasonMatches = existingSeason.matches + 1;
    const seasonGoals = existingSeason.goals + tally.goals;
    const seasonAssists = existingSeason.assists + tally.assists;
    const seasonTeamGoals = existingSeason.teamGoalsPlayed + teamGoalsForMatch;

    const updatedSeason: PlayerSeasonRow = {
      ...existingSeason,
      matches: seasonMatches,
      goals: seasonGoals,
      assists: seasonAssists,
      yellowCards: existingSeason.yellowCards + tally.yellowCards,
      redCards: existingSeason.redCards + tally.redCards,
      wins: existingSeason.wins + winInc,
      draws: existingSeason.draws + drawInc,
      losses: existingSeason.losses + lossInc,
      teamGoalsPlayed: seasonTeamGoals,
      goalsPerMatch: roundRatio(seasonGoals, seasonMatches),
      assistsPerMatch: roundRatio(seasonAssists, seasonMatches),
      teamGoalSharePct: computeSharePercent(seasonGoals, seasonTeamGoals),
      teamAssistSharePct: computeSharePercent(seasonAssists, seasonTeamGoals),
    };

    return {
      totals: {
        matches: state.totals.matches + 1,
        goals: state.totals.goals + tally.goals,
        assists: state.totals.assists + tally.assists,
        yellowCards: state.totals.yellowCards + tally.yellowCards,
        redCards: state.totals.redCards + tally.redCards,
        wins: state.totals.wins + winInc,
        draws: state.totals.draws + drawInc,
        losses: state.totals.losses + lossInc,
        teamGoalsPlayed: state.totals.teamGoalsPlayed + teamGoalsForMatch,
      },
      seasonsById: {
        ...state.seasonsById,
        [seasonKey]: updatedSeason,
      },
      matches: [...state.matches, matchRow],
      goalMinutes: [...state.goalMinutes, ...tally.goalMinutes],
    };
  }, EMPTY_ACCUMULATOR);

  const sortedMatches = acc.matches.toSorted((first, second) =>
    second.date.localeCompare(first.date),
  );
  const seasons = Object.values(acc.seasonsById).toSorted((first, second) =>
    second.seasonName.localeCompare(first.seasonName, 'nl-BE'),
  );
  const assistPairs = aggregateAssistPairs(allCategoryAssistEvents);
  const basePartners = getPlayerAssistPartners(
    assistPairs,
    playerId,
    playerNameById,
  );
  const assistPartners = enrichAssistPartners(
    basePartners,
    assistPairs,
    playerId,
  );

  return {
    totals: {
      ...acc.totals,
      goalsPerMatch: roundRatio(acc.totals.goals, acc.totals.matches),
      assistsPerMatch: roundRatio(acc.totals.assists, acc.totals.matches),
      teamGoalSharePct: computeSharePercent(
        acc.totals.goals,
        acc.totals.teamGoalsPlayed,
      ),
      teamAssistSharePct: computeSharePercent(
        acc.totals.assists,
        acc.totals.teamGoalsPlayed,
      ),
    },
    seasons,
    matches: sortedMatches,
    assistPartners,
    goalTimingBuckets: buildGoalTimingBuckets(acc.goalMinutes),
  };
}
