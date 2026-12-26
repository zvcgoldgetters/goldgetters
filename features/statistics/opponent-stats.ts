import type { EnrichedMatchRecord } from '@/lib/statistics';

export type OpponentLogoImage = {
  src: string;
  alt: string;
  focalX?: number | null;
  focalY?: number | null;
};

export type PublicOpponentStatsRow = {
  opponentId: string;
  opponentSlug?: string | null;
  opponentName: string;
  opponentLogo?: OpponentLogoImage | null;
  matchCount: number;
  wins: number;
  draws: number;
  losses: number;
  goalsFor: number;
  goalsAgainst: number;
};

type OpponentMatch = Pick<
  EnrichedMatchRecord,
  'homeTeamId' | 'awayTeamId' | 'homeScore' | 'awayScore'
>;

export function computeOpponentStats(
  matches: readonly OpponentMatch[],
  goldgettersTeamIds: ReadonlySet<string>,
  teamNamesById: ReadonlyMap<string, string>,
  teamSlugsById?: ReadonlyMap<string, string | null>,
  teamLogosById?: ReadonlyMap<string, OpponentLogoImage | null>,
): PublicOpponentStatsRow[] {
  const rows = matches.reduce<Record<string, PublicOpponentStatsRow>>(
    (currentRows, match) => {
      const { homeTeamId, awayTeamId, homeScore, awayScore } = match;
      if (
        homeTeamId === null ||
        awayTeamId === null ||
        homeScore === null ||
        awayScore === null
      ) {
        return currentRows;
      }

      const goldgettersAtHome = goldgettersTeamIds.has(homeTeamId);
      const goldgettersAway = goldgettersTeamIds.has(awayTeamId);
      if (goldgettersAtHome === goldgettersAway) {
        return currentRows;
      }

      const opponentId = goldgettersAtHome ? awayTeamId : homeTeamId;
      const opponentName = teamNamesById.get(opponentId);
      if (opponentName === undefined) {
        return currentRows;
      }

      const goalsFor = goldgettersAtHome ? homeScore : awayScore;
      const goalsAgainst = goldgettersAtHome ? awayScore : homeScore;
      const current = currentRows[opponentId] ?? {
        opponentId,
        opponentSlug: teamSlugsById?.get(opponentId) ?? null,
        opponentName,
        opponentLogo: teamLogosById?.get(opponentId) ?? null,
        matchCount: 0,
        wins: 0,
        draws: 0,
        losses: 0,
        goalsFor: 0,
        goalsAgainst: 0,
      };

      return {
        ...currentRows,
        [opponentId]: {
          ...current,
          matchCount: current.matchCount + 1,
          wins: current.wins + Number(goalsFor > goalsAgainst),
          draws: current.draws + Number(goalsFor === goalsAgainst),
          losses: current.losses + Number(goalsFor < goalsAgainst),
          goalsFor: current.goalsFor + goalsFor,
          goalsAgainst: current.goalsAgainst + goalsAgainst,
        },
      };
    },
    {},
  );

  return Object.values(rows).sort(
    (first, second) =>
      second.matchCount - first.matchCount ||
      second.wins - first.wins ||
      second.goalsFor -
        second.goalsAgainst -
        (first.goalsFor - first.goalsAgainst) ||
      first.opponentName.localeCompare(second.opponentName, 'nl-BE'),
  );
}

export type OpponentHeadToHeadStats = {
  matchCount: number;
  lastMatchDate: string | null;
  wins: number;
  draws: number;
  losses: number;
  goalsFor: number;
  goalsAgainst: number;
  goalDifference: number;
};

type HeadToHeadMatch = OpponentMatch & {
  date: string | null;
};

export function computeOpponentHeadToHead(
  matches: readonly HeadToHeadMatch[],
  goldgettersTeamIds: ReadonlySet<string>,
): OpponentHeadToHeadStats {
  const initial: OpponentHeadToHeadStats = {
    matchCount: 0,
    lastMatchDate: null,
    wins: 0,
    draws: 0,
    losses: 0,
    goalsFor: 0,
    goalsAgainst: 0,
    goalDifference: 0,
  };

  return matches.reduce<OpponentHeadToHeadStats>((current, match) => {
    const { homeTeamId, awayTeamId, homeScore, awayScore, date } = match;
    if (
      homeTeamId === null ||
      awayTeamId === null ||
      homeScore === null ||
      awayScore === null
    ) {
      return current;
    }

    const goldgettersAtHome = goldgettersTeamIds.has(homeTeamId);
    const goldgettersAway = goldgettersTeamIds.has(awayTeamId);
    if (goldgettersAtHome === goldgettersAway) {
      return current;
    }

    const gf = goldgettersAtHome ? homeScore : awayScore;
    const ga = goldgettersAtHome ? awayScore : homeScore;
    const goalsFor = current.goalsFor + gf;
    const goalsAgainst = current.goalsAgainst + ga;
    const lastMatchDate =
      date !== null &&
      (current.lastMatchDate === null || date > current.lastMatchDate)
        ? date
        : current.lastMatchDate;

    return {
      matchCount: current.matchCount + 1,
      lastMatchDate,
      wins: current.wins + Number(gf > ga),
      draws: current.draws + Number(gf === ga),
      losses: current.losses + Number(gf < ga),
      goalsFor,
      goalsAgainst,
      goalDifference: goalsFor - goalsAgainst,
    };
  }, initial);
}
