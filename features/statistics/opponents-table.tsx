import { Fragment } from 'react';
import {
  NumericHeatCell,
  OpponentTableScrollRegion,
  OpponentTableTeamCrest,
  OpponentTableTeamLink,
  OpponentTableTeamName,
  RightAlignedHead,
  StatisticsLegendTerm,
  StickyTextCell,
  StickyTextHead,
} from '@/components/goldgetters/design/data-table';
import { GoldgettersStack } from '@/components/goldgetters/layout/stack';
import { BodyText } from '@/components/goldgetters/design/typography';
import { Table, TableBody, TableHeader, TableRow } from '@/components/ui/table';
import { buildOpponentStatsHref } from '@/lib/statistics';
import {
  buildTopThreeMedalMap,
  computeGoalDiffRatio,
  computeRatio,
  formatAverage,
  formatWinPercentage,
  getAverage,
  getMedalForValue,
} from '@/lib/statistics-presentation';
import type { PublicOpponentStatsRow } from './data';

const numericColumns = [
  ['Wed.', 'Gespeeld'],
  ['W', 'Gewonnen'],
  ['G', 'Gelijk'],
  ['V', 'Verloren'],
  ['D+', 'Doelpunten voor'],
  ['D-', 'Doelpunten tegen'],
  ['W%', 'Winstpercentage'],
  ['D+/w', 'Doelpunten voor per wedstrijd'],
  ['D-/w', 'Doelpunten tegen per wedstrijd'],
  ['±/w', 'Doelpuntensaldo per wedstrijd'],
] as const;

export function buildOpponentHref(opponent: {
  opponentId: string;
  opponentSlug?: string | null;
}): string {
  return buildOpponentStatsHref({
    id: opponent.opponentId,
    slug: opponent.opponentSlug,
  });
}

function getTeamInitials(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter((part) => part.length > 0);
  if (parts.length === 0) {
    return '?';
  }
  if (parts.length === 1) {
    return parts[0].slice(0, 2).toUpperCase();
  }
  return `${parts[0][0] ?? ''}${parts[1][0] ?? ''}`.toUpperCase();
}

function computeOpponentTableMetrics(
  opponents: readonly PublicOpponentStatsRow[],
) {
  const matchCounts = opponents.map((opponent) => opponent.matchCount);
  const wins = opponents.map((opponent) => opponent.wins);
  const draws = opponents.map((opponent) => opponent.draws);
  const losses = opponents.map((opponent) => opponent.losses);
  const goalsFor = opponents.map((opponent) => opponent.goalsFor);
  const goalsAgainst = opponents.map((opponent) => opponent.goalsAgainst);
  const winRates = opponents.map((opponent) =>
    getAverage(opponent.wins, opponent.matchCount),
  );
  const goalsForAvgs = opponents.map((opponent) =>
    getAverage(opponent.goalsFor, opponent.matchCount),
  );
  const goalsAgainstAvgs = opponents.map((opponent) =>
    getAverage(opponent.goalsAgainst, opponent.matchCount),
  );
  const goalDiffAvgs = opponents.map((opponent) =>
    getAverage(opponent.goalsFor - opponent.goalsAgainst, opponent.matchCount),
  );

  return {
    maxValues: {
      matchCount: Math.max(0, ...matchCounts),
      wins: Math.max(0, ...wins),
      draws: Math.max(0, ...draws),
      losses: Math.max(0, ...losses),
      goalsFor: Math.max(0, ...goalsFor),
      goalsAgainst: Math.max(0, ...goalsAgainst),
      winRate: Math.max(0, ...winRates),
      goalsForAvg: Math.max(0, ...goalsForAvgs),
      goalsAgainstAvg: Math.max(0, ...goalsAgainstAvgs),
      positiveGoalDiffAvg: Math.max(0, ...goalDiffAvgs),
      negativeGoalDiffAvg: Math.max(
        0,
        ...goalDiffAvgs.filter((value) => value < 0).map(Math.abs),
      ),
    },
    medalMaps: {
      matchCount: buildTopThreeMedalMap(matchCounts),
      wins: buildTopThreeMedalMap(wins),
      draws: buildTopThreeMedalMap(draws),
      goalsFor: buildTopThreeMedalMap(goalsFor),
      winRate: buildTopThreeMedalMap(winRates),
      goalsForAvg: buildTopThreeMedalMap(goalsForAvgs),
      goalDifferenceAvg: buildTopThreeMedalMap(goalDiffAvgs),
    },
  };
}

export function OpponentsTable({
  opponents,
}: {
  opponents: readonly PublicOpponentStatsRow[];
}) {
  if (opponents.length === 0) {
    return (
      <BodyText size="base" tone="muted">
        Er zijn nog geen uitslagen per tegenstander beschikbaar.
      </BodyText>
    );
  }

  const { maxValues, medalMaps } = computeOpponentTableMetrics(opponents);

  return (
    <GoldgettersStack gap="sm">
      <BodyText size="compact" tone="muted">
        {numericColumns.map(([abbreviation, label], index) => (
          <Fragment key={abbreviation}>
            {index > 0 ? ' · ' : null}
            <StatisticsLegendTerm>
              {`${abbreviation} = ${label.toLowerCase()}`}
            </StatisticsLegendTerm>
          </Fragment>
        ))}
      </BodyText>
      <OpponentTableScrollRegion label="Statistieken per tegenstander">
        <Table>
          <TableHeader>
            <TableRow>
              <StickyTextHead>Tegenstander</StickyTextHead>
              {numericColumns.map(([abbreviation, label]) => (
                <RightAlignedHead
                  key={abbreviation}
                  scope="col"
                  aria-label={label}
                >
                  {abbreviation}
                </RightAlignedHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {opponents.map((opponent) => {
              const goalDiff = opponent.goalsFor - opponent.goalsAgainst;
              const winRate = getAverage(opponent.wins, opponent.matchCount);
              const goalsForAvg = getAverage(
                opponent.goalsFor,
                opponent.matchCount,
              );
              const goalsAgainstAvg = getAverage(
                opponent.goalsAgainst,
                opponent.matchCount,
              );
              const goalDiffAvg = getAverage(goalDiff, opponent.matchCount);

              return (
                <TableRow key={opponent.opponentId}>
                  <StickyTextCell title={opponent.opponentName} expanded>
                    <OpponentTableTeamLink href={buildOpponentHref(opponent)}>
                      <OpponentTableTeamCrest
                        image={
                          opponent.opponentLogo
                            ? { ...opponent.opponentLogo, alt: '' }
                            : null
                        }
                        fallbackLabel={getTeamInitials(opponent.opponentName)}
                      />
                      <OpponentTableTeamName>
                        {opponent.opponentName}
                      </OpponentTableTeamName>
                    </OpponentTableTeamLink>
                  </StickyTextCell>
                  <NumericHeatCell
                    ratio={computeRatio(
                      opponent.matchCount,
                      maxValues.matchCount,
                    )}
                    isZero={opponent.matchCount === 0}
                    zeroTone="muted"
                    medal={getMedalForValue(
                      opponent.matchCount,
                      medalMaps.matchCount,
                    )}
                  >
                    {opponent.matchCount}
                  </NumericHeatCell>
                  <NumericHeatCell
                    ratio={computeRatio(opponent.wins, maxValues.wins)}
                    isZero={opponent.wins === 0}
                    zeroTone="muted"
                    medal={getMedalForValue(opponent.wins, medalMaps.wins)}
                  >
                    {opponent.wins}
                  </NumericHeatCell>
                  <NumericHeatCell
                    ratio={computeRatio(opponent.draws, maxValues.draws)}
                    isZero={opponent.draws === 0}
                    zeroTone="muted"
                    medal={getMedalForValue(opponent.draws, medalMaps.draws)}
                  >
                    {opponent.draws}
                  </NumericHeatCell>
                  <NumericHeatCell
                    ratio={computeRatio(opponent.losses, maxValues.losses)}
                    tone="inverted"
                    isZero={opponent.losses === 0}
                    zeroTone="muted"
                  >
                    {opponent.losses}
                  </NumericHeatCell>
                  <NumericHeatCell
                    ratio={computeRatio(opponent.goalsFor, maxValues.goalsFor)}
                    isZero={opponent.goalsFor === 0}
                    zeroTone="muted"
                    medal={getMedalForValue(
                      opponent.goalsFor,
                      medalMaps.goalsFor,
                    )}
                  >
                    {opponent.goalsFor}
                  </NumericHeatCell>
                  <NumericHeatCell
                    ratio={computeRatio(
                      opponent.goalsAgainst,
                      maxValues.goalsAgainst,
                    )}
                    tone="inverted"
                    isZero={opponent.goalsAgainst === 0}
                    zeroTone="muted"
                  >
                    {opponent.goalsAgainst}
                  </NumericHeatCell>
                  <NumericHeatCell
                    ratio={computeRatio(winRate, maxValues.winRate)}
                    isZero={winRate === 0}
                    zeroTone="muted"
                    medal={getMedalForValue(winRate, medalMaps.winRate)}
                  >
                    {formatWinPercentage(opponent.wins, opponent.matchCount)}
                  </NumericHeatCell>
                  <NumericHeatCell
                    ratio={computeRatio(goalsForAvg, maxValues.goalsForAvg)}
                    isZero={goalsForAvg === 0}
                    zeroTone="muted"
                    medal={getMedalForValue(goalsForAvg, medalMaps.goalsForAvg)}
                  >
                    {formatAverage(opponent.goalsFor, opponent.matchCount)}
                  </NumericHeatCell>
                  <NumericHeatCell
                    ratio={computeRatio(
                      goalsAgainstAvg,
                      maxValues.goalsAgainstAvg,
                    )}
                    tone="inverted"
                    isZero={goalsAgainstAvg === 0}
                    zeroTone="muted"
                  >
                    {formatAverage(opponent.goalsAgainst, opponent.matchCount)}
                  </NumericHeatCell>
                  <NumericHeatCell
                    ratio={computeGoalDiffRatio(
                      goalDiffAvg,
                      maxValues.positiveGoalDiffAvg,
                      maxValues.negativeGoalDiffAvg,
                    )}
                    tone={goalDiffAvg < 0 ? 'negative' : 'performance'}
                    isZero={goalDiffAvg === 0}
                    zeroTone="muted"
                    medal={getMedalForValue(
                      goalDiffAvg,
                      medalMaps.goalDifferenceAvg,
                    )}
                  >
                    {formatAverage(goalDiff, opponent.matchCount)}
                  </NumericHeatCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </OpponentTableScrollRegion>
    </GoldgettersStack>
  );
}
