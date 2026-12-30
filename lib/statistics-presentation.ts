import { formatDate } from '@/lib/date-formatting';

export type SortDirection = 'asc' | 'desc';

export type MedalRank = 'gold' | 'silver' | 'bronze';

export type PlayerStatsInput = {
  playerId: string | number;
  playerName: string;
  shirtNumber: number | null;
  appearances: number;
  goals: number;
  assists: number;
  yellowCards: number;
  redCards: number;
};

export type VenueStatsInput = {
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

export type ScorersSortKey =
  | 'playerName'
  | 'appearances'
  | 'goals'
  | 'assists'
  | 'total'
  | 'goalsAvg'
  | 'assistsAvg'
  | 'totalAvg'
  | 'yellowCards'
  | 'redCards';

export type VenuesSortKey =
  | 'venueName'
  | 'matchCount'
  | 'wins'
  | 'draws'
  | 'losses'
  | 'goalsFor'
  | 'goalsAgainst'
  | 'goalDifference'
  | 'winRate'
  | 'goalsForAvg'
  | 'goalsAgainstAvg'
  | 'goalDifferenceAvg'
  | 'lastPlayedAt';

export type MinuteBucketInput = {
  label: string;
  scored: number;
  scoredRegular?: number;
  scoredOwnGoal?: number;
  conceded: number;
  concededRegular?: number;
  concededOwnGoal?: number;
};

const AVERAGE_DECIMALS = 2;
const PERCENT_SCALE = 100;
const ISO_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const SHORT_YEAR_SLICE = 2;
const MEDAL_RANKS: readonly MedalRank[] = ['gold', 'silver', 'bronze'];

const POSITIVE_MIN_ALPHA = 0.24;
const POSITIVE_ALPHA_RANGE = 0.08;
const NEGATIVE_MIN_ALPHA = 0.16;
const NEGATIVE_ALPHA_RANGE = 0.2;
const ALPHA_DECIMALS = 3;
const MIDPOINT_RATIO = 0.5;
const BLUE_CHANNEL_INDEX = 2;

const HEATMAP_RED = [220, 38, 38] as const;
const HEATMAP_ORANGE = [234, 138, 28] as const;
const HEATMAP_GREEN = [34, 197, 94] as const;
const NEGATIVE_AMBER = [245, 158, 11] as const;

type RgbColor = readonly [number, number, number];

export function getAverage(value: number, count: number): number {
  return count > 0 ? value / count : 0;
}

export function formatPerMatchAverage(value: number, matches: number): string {
  if (matches <= 0) {
    return '—';
  }
  return new Intl.NumberFormat('nl-BE', {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  }).format(value / matches);
}

export function formatAverage(value: number, count: number): string {
  if (count <= 0) {
    return '0.00';
  }
  return (value / count).toFixed(AVERAGE_DECIMALS);
}

export function formatWinPercentage(wins: number, matchCount: number): string {
  if (matchCount <= 0) {
    return '0%';
  }
  return `${Math.round((wins / matchCount) * PERCENT_SCALE)}%`;
}

export function formatOpponentLastMatchDate(value: string | null): string {
  return (
    formatDate(value, {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    }) ?? '—'
  );
}

export function formatShortDate(isoDate: string | null): string {
  if (isoDate === null) {
    return '—';
  }
  const match = ISO_DATE_PATTERN.exec(isoDate);
  if (!match) {
    return isoDate;
  }
  const [, year, month, day] = match;
  return `${day}/${month}/${year.slice(SHORT_YEAR_SLICE)}`;
}

export function computeRatio(value: number, max: number): number | undefined {
  return max > 0 ? value / max : undefined;
}

export function computeGoalDiffRatio(
  goalDiff: number,
  positiveMax: number,
  negativeMax: number,
): number | undefined {
  if (goalDiff > 0) {
    return computeRatio(goalDiff, positiveMax);
  }
  if (goalDiff < 0) {
    return computeRatio(Math.abs(goalDiff), negativeMax);
  }
  return undefined;
}

export function clampRatio(ratio: number): number {
  return Math.min(1, Math.max(0, ratio));
}

function interpolateRgb(
  from: RgbColor,
  to: RgbColor,
  progress: number,
): RgbColor {
  return [
    Math.round(from[0] + (to[0] - from[0]) * progress),
    Math.round(from[1] + (to[1] - from[1]) * progress),
    Math.round(
      from[BLUE_CHANNEL_INDEX] +
        (to[BLUE_CHANNEL_INDEX] - from[BLUE_CHANNEL_INDEX]) * progress,
    ),
  ];
}

export function formatPositiveHeatmapBg(ratio: number): string {
  const [red, green, blue] =
    ratio <= MIDPOINT_RATIO
      ? interpolateRgb(HEATMAP_RED, HEATMAP_ORANGE, ratio / MIDPOINT_RATIO)
      : interpolateRgb(
          HEATMAP_ORANGE,
          HEATMAP_GREEN,
          (ratio - MIDPOINT_RATIO) / MIDPOINT_RATIO,
        );
  const alpha = (POSITIVE_MIN_ALPHA + ratio * POSITIVE_ALPHA_RANGE).toFixed(
    ALPHA_DECIMALS,
  );
  return `rgba(${red}, ${green}, ${blue}, ${alpha})`;
}

export function formatNegativeHeatmapBg(ratio: number): string {
  const [red, green, blue] = interpolateRgb(NEGATIVE_AMBER, HEATMAP_RED, ratio);
  const alpha = (NEGATIVE_MIN_ALPHA + ratio * NEGATIVE_ALPHA_RANGE).toFixed(
    ALPHA_DECIMALS,
  );
  return `rgba(${red}, ${green}, ${blue}, ${alpha})`;
}

export function formatInvertedHeatmapBg(ratio: number): string {
  const [red, green, blue] =
    ratio <= MIDPOINT_RATIO
      ? interpolateRgb(HEATMAP_GREEN, HEATMAP_ORANGE, ratio / MIDPOINT_RATIO)
      : interpolateRgb(
          HEATMAP_ORANGE,
          HEATMAP_RED,
          (ratio - MIDPOINT_RATIO) / MIDPOINT_RATIO,
        );
  const alpha = (POSITIVE_MIN_ALPHA + ratio * POSITIVE_ALPHA_RANGE).toFixed(
    ALPHA_DECIMALS,
  );
  return `rgba(${red}, ${green}, ${blue}, ${alpha})`;
}

export function buildTopThreeMedalMap(
  values: readonly number[],
): Map<number, MedalRank> {
  const uniquePositive = [...new Set(values.filter((value) => value > 0))].sort(
    (left, right) => right - left,
  );
  return new Map(
    uniquePositive
      .slice(0, MEDAL_RANKS.length)
      .map((value, index): [number, MedalRank] => [value, MEDAL_RANKS[index]]),
  );
}

export function getMedalForValue(
  value: number,
  medalMap: ReadonlyMap<number, MedalRank>,
): MedalRank | undefined {
  if (value <= 0) {
    return undefined;
  }
  return medalMap.get(value);
}

export function getScorerNumericSortValue(
  player: PlayerStatsInput,
  key: Exclude<ScorersSortKey, 'playerName'>,
): number {
  const total = player.goals + player.assists;
  switch (key) {
    case 'appearances':
      return player.appearances;
    case 'goals':
      return player.goals;
    case 'assists':
      return player.assists;
    case 'total':
      return total;
    case 'goalsAvg':
      return getAverage(player.goals, player.appearances);
    case 'assistsAvg':
      return getAverage(player.assists, player.appearances);
    case 'totalAvg':
      return getAverage(total, player.appearances);
    case 'yellowCards':
      return player.yellowCards;
    case 'redCards':
      return player.redCards;
  }
}

export function sortPlayers<T extends PlayerStatsInput>(
  players: readonly T[],
  sortKey: ScorersSortKey,
  direction: SortDirection,
): T[] {
  const factor = direction === 'asc' ? 1 : -1;
  return [...players].sort((left, right) => {
    if (sortKey === 'playerName') {
      return left.playerName.localeCompare(right.playerName, 'nl') * factor;
    }
    const diff =
      getScorerNumericSortValue(left, sortKey) -
      getScorerNumericSortValue(right, sortKey);
    if (diff !== 0) {
      return diff * factor;
    }
    if (right.goals !== left.goals) {
      return right.goals - left.goals;
    }
    return left.playerName.localeCompare(right.playerName, 'nl');
  });
}

export function computePlayerTableMetrics(
  players: readonly PlayerStatsInput[],
) {
  const medalMaps = {
    appearances: buildTopThreeMedalMap(
      players.map((player) => player.appearances),
    ),
    goals: buildTopThreeMedalMap(players.map((player) => player.goals)),
    assists: buildTopThreeMedalMap(players.map((player) => player.assists)),
    total: buildTopThreeMedalMap(
      players.map((player) => player.goals + player.assists),
    ),
    goalsAvg: buildTopThreeMedalMap(
      players.map((player) => getAverage(player.goals, player.appearances)),
    ),
    assistsAvg: buildTopThreeMedalMap(
      players.map((player) => getAverage(player.assists, player.appearances)),
    ),
    totalAvg: buildTopThreeMedalMap(
      players.map((player) =>
        getAverage(player.goals + player.assists, player.appearances),
      ),
    ),
  };

  const maxValues = players.reduce(
    (acc, player) => {
      const total = player.goals + player.assists;
      return {
        appearances: Math.max(acc.appearances, player.appearances),
        goals: Math.max(acc.goals, player.goals),
        assists: Math.max(acc.assists, player.assists),
        total: Math.max(acc.total, total),
        goalsAvg: Math.max(
          acc.goalsAvg,
          getAverage(player.goals, player.appearances),
        ),
        assistsAvg: Math.max(
          acc.assistsAvg,
          getAverage(player.assists, player.appearances),
        ),
        totalAvg: Math.max(acc.totalAvg, getAverage(total, player.appearances)),
        yellowCards: Math.max(acc.yellowCards, player.yellowCards),
        redCards: Math.max(acc.redCards, player.redCards),
      };
    },
    {
      appearances: 0,
      goals: 0,
      assists: 0,
      total: 0,
      goalsAvg: 0,
      assistsAvg: 0,
      totalAvg: 0,
      yellowCards: 0,
      redCards: 0,
    },
  );

  return { medalMaps, maxValues };
}

export function getVenueNumericSortValue(
  venue: VenueStatsInput,
  key: Exclude<VenuesSortKey, 'venueName' | 'lastPlayedAt'>,
): number {
  const goalDiff = venue.goalsFor - venue.goalsAgainst;
  switch (key) {
    case 'matchCount':
      return venue.matchCount;
    case 'wins':
      return venue.wins;
    case 'draws':
      return venue.draws;
    case 'losses':
      return venue.losses;
    case 'goalsFor':
      return venue.goalsFor;
    case 'goalsAgainst':
      return venue.goalsAgainst;
    case 'goalDifference':
      return goalDiff;
    case 'winRate':
      return getAverage(venue.wins, venue.matchCount);
    case 'goalsForAvg':
      return getAverage(venue.goalsFor, venue.matchCount);
    case 'goalsAgainstAvg':
      return getAverage(venue.goalsAgainst, venue.matchCount);
    case 'goalDifferenceAvg':
      return getAverage(goalDiff, venue.matchCount);
  }
}

export function sortVenues<T extends VenueStatsInput>(
  venues: readonly T[],
  sortKey: VenuesSortKey,
  direction: SortDirection,
): T[] {
  const factor = direction === 'asc' ? 1 : -1;
  return [...venues].sort((left, right) => {
    if (sortKey === 'venueName') {
      return left.venueName.localeCompare(right.venueName, 'nl') * factor;
    }
    if (sortKey === 'lastPlayedAt') {
      if (left.lastPlayedAt === right.lastPlayedAt) {
        return left.venueName.localeCompare(right.venueName, 'nl');
      }
      if (left.lastPlayedAt === null) {
        return 1;
      }
      if (right.lastPlayedAt === null) {
        return -1;
      }
      return left.lastPlayedAt.localeCompare(right.lastPlayedAt) * factor;
    }

    const diff =
      getVenueNumericSortValue(left, sortKey) -
      getVenueNumericSortValue(right, sortKey);
    if (diff !== 0) {
      return diff * factor;
    }
    if (right.matchCount !== left.matchCount) {
      return right.matchCount - left.matchCount;
    }
    return left.venueName.localeCompare(right.venueName, 'nl');
  });
}

export function computeVenueTableMetrics(venues: readonly VenueStatsInput[]) {
  const medalMaps = {
    matchCount: buildTopThreeMedalMap(venues.map((venue) => venue.matchCount)),
    wins: buildTopThreeMedalMap(venues.map((venue) => venue.wins)),
    draws: buildTopThreeMedalMap(venues.map((venue) => venue.draws)),
    goalsFor: buildTopThreeMedalMap(venues.map((venue) => venue.goalsFor)),
    goalDifference: buildTopThreeMedalMap(
      venues.map((venue) => venue.goalsFor - venue.goalsAgainst),
    ),
    winRate: buildTopThreeMedalMap(
      venues.map((venue) => getAverage(venue.wins, venue.matchCount)),
    ),
    goalsForAvg: buildTopThreeMedalMap(
      venues.map((venue) => getAverage(venue.goalsFor, venue.matchCount)),
    ),
    goalDifferenceAvg: buildTopThreeMedalMap(
      venues.map((venue) =>
        getAverage(venue.goalsFor - venue.goalsAgainst, venue.matchCount),
      ),
    ),
  };

  const maxValues = venues.reduce(
    (acc, venue) => {
      const goalDiff = venue.goalsFor - venue.goalsAgainst;
      const winRate = getAverage(venue.wins, venue.matchCount);
      const goalsForAvg = getAverage(venue.goalsFor, venue.matchCount);
      const goalsAgainstAvg = getAverage(venue.goalsAgainst, venue.matchCount);
      const goalDiffAvg = getAverage(goalDiff, venue.matchCount);
      return {
        matchCount: Math.max(acc.matchCount, venue.matchCount),
        wins: Math.max(acc.wins, venue.wins),
        draws: Math.max(acc.draws, venue.draws),
        losses: Math.max(acc.losses, venue.losses),
        goalsFor: Math.max(acc.goalsFor, venue.goalsFor),
        goalsAgainst: Math.max(acc.goalsAgainst, venue.goalsAgainst),
        positiveGoalDiff: Math.max(acc.positiveGoalDiff, goalDiff),
        negativeGoalDiff: Math.max(
          acc.negativeGoalDiff,
          goalDiff < 0 ? Math.abs(goalDiff) : 0,
        ),
        winRate: Math.max(acc.winRate, winRate),
        goalsForAvg: Math.max(acc.goalsForAvg, goalsForAvg),
        goalsAgainstAvg: Math.max(acc.goalsAgainstAvg, goalsAgainstAvg),
        positiveGoalDiffAvg: Math.max(acc.positiveGoalDiffAvg, goalDiffAvg),
        negativeGoalDiffAvg: Math.max(
          acc.negativeGoalDiffAvg,
          goalDiffAvg < 0 ? Math.abs(goalDiffAvg) : 0,
        ),
      };
    },
    {
      matchCount: 0,
      wins: 0,
      draws: 0,
      losses: 0,
      goalsFor: 0,
      goalsAgainst: 0,
      positiveGoalDiff: 0,
      negativeGoalDiff: 0,
      winRate: 0,
      goalsForAvg: 0,
      goalsAgainstAvg: 0,
      positiveGoalDiffAvg: 0,
      negativeGoalDiffAvg: 0,
    },
  );

  return { medalMaps, maxValues };
}

export function computeOutcomePercentage(value: number, total: number): number {
  return total > 0 ? Math.round((value / total) * PERCENT_SCALE) : 0;
}

export function computeGoalBalanceMetrics({
  matchCount,
  goalsFor,
  goalsAgainst,
}: {
  matchCount: number;
  goalsFor: number;
  goalsAgainst: number;
}) {
  const goalDiff = goalsFor - goalsAgainst;
  const formattedDiff = goalDiff > 0 ? `+${goalDiff}` : String(goalDiff);
  const avgFor = formatAverage(goalsFor, matchCount);
  const avgAgainst = formatAverage(goalsAgainst, matchCount);
  const totalGoals = goalsFor + goalsAgainst;
  const hasGoals = totalGoals > 0;
  const forPct = hasGoals
    ? Math.round((goalsFor / totalGoals) * PERCENT_SCALE)
    : 0;
  const againstPct = hasGoals ? PERCENT_SCALE - forPct : 0;

  return {
    goalDiff,
    formattedDiff,
    avgFor,
    avgAgainst,
    hasGoals,
    forPct,
    againstPct,
  };
}

export function mapMinuteDistributionData(
  buckets: readonly MinuteBucketInput[],
) {
  return buckets.map((bucket) => ({
    label: bucket.label,
    scoredRegular: bucket.scoredRegular ?? bucket.scored,
    scoredOwnGoal: bucket.scoredOwnGoal ?? 0,
    concededRegular: bucket.concededRegular ?? bucket.conceded,
    concededOwnGoal: bucket.concededOwnGoal ?? 0,
  }));
}
