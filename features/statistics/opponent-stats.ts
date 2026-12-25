import type { EnrichedMatchRecord } from '@/lib/statistics';

export type PublicOpponentStatsRow = {
  opponentId: string;
  opponentName: string;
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
        opponentName,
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
