import Link from 'next/link';
import { Fragment } from 'react';
import {
  NumericHeatCell,
  StickyTextCell,
  StickyTextHead,
} from '@/components/goldgetters/design/data-table';
import { MediaFrame } from '@/components/goldgetters/design/media-frame';
import { GoldgettersStack } from '@/components/goldgetters/layout/stack';
import { BodyText } from '@/components/goldgetters/design/typography';
import {
  Table,
  TableBody,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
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
      <BodyText size="base" tone="muted" className="text-sm leading-6">
        {numericColumns.map(([abbreviation, label], index) => (
          <Fragment key={abbreviation}>
            {index > 0 ? ' · ' : null}
            <span className="whitespace-nowrap">
              {`${abbreviation} = ${label.toLowerCase()}`}
            </span>
          </Fragment>
        ))}
      </BodyText>
      <div
        role="region"
        aria-label="Statistieken per tegenstander"
        tabIndex={0}
        className="overflow-x-auto rounded-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
      >
        <Table containerClassName="overflow-visible">
          <TableHeader>
            <TableRow>
              <StickyTextHead>Tegenstander</StickyTextHead>
              {numericColumns.map(([abbreviation, label]) => (
                <TableHead
                  key={abbreviation}
                  scope="col"
                  aria-label={label}
                  className="text-right"
                >
                  {abbreviation}
                </TableHead>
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
                  <StickyTextCell
                    title={opponent.opponentName}
                    className="max-w-none overflow-visible"
                  >
                    <Link
                      href={buildOpponentHref(opponent)}
                      className="group inline-flex max-w-26 items-center gap-1 rounded-sm font-medium min-[360px]:max-w-[7.5rem] sm:max-w-52 sm:gap-2 md:max-w-96 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                    >
                      <MediaFrame
                        image={
                          opponent.opponentLogo
                            ? { ...opponent.opponentLogo, alt: '' }
                            : null
                        }
                        fallbackLabel={getTeamInitials(opponent.opponentName)}
                        variant="crestSmall"
                        className="hidden sm:flex"
                      />
                      <span className="min-w-0 wrap-break-word whitespace-normal underline decoration-current/35 underline-offset-4 transition-colors duration-150 ease-state-change group-hover:text-brand-gold-ink group-hover:decoration-current motion-reduce:transition-none">
                        {opponent.opponentName}
                      </span>
                    </Link>
                  </StickyTextCell>
                  <NumericHeatCell
                    ratio={computeRatio(
                      opponent.matchCount,
                      maxValues.matchCount,
                    )}
                    isZero={opponent.matchCount === 0}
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
                    medal={getMedalForValue(opponent.wins, medalMaps.wins)}
                  >
                    {opponent.wins}
                  </NumericHeatCell>
                  <NumericHeatCell
                    ratio={computeRatio(opponent.draws, maxValues.draws)}
                    isZero={opponent.draws === 0}
                    medal={getMedalForValue(opponent.draws, medalMaps.draws)}
                  >
                    {opponent.draws}
                  </NumericHeatCell>
                  <NumericHeatCell
                    ratio={computeRatio(opponent.losses, maxValues.losses)}
                    tone="inverted"
                    isZero={opponent.losses === 0}
                  >
                    {opponent.losses}
                  </NumericHeatCell>
                  <NumericHeatCell
                    ratio={computeRatio(opponent.goalsFor, maxValues.goalsFor)}
                    isZero={opponent.goalsFor === 0}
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
                  >
                    {opponent.goalsAgainst}
                  </NumericHeatCell>
                  <NumericHeatCell
                    ratio={computeRatio(winRate, maxValues.winRate)}
                    isZero={winRate === 0}
                    medal={getMedalForValue(winRate, medalMaps.winRate)}
                  >
                    {formatWinPercentage(opponent.wins, opponent.matchCount)}
                  </NumericHeatCell>
                  <NumericHeatCell
                    ratio={computeRatio(goalsForAvg, maxValues.goalsForAvg)}
                    isZero={goalsForAvg === 0}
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
      </div>
    </GoldgettersStack>
  );
}
