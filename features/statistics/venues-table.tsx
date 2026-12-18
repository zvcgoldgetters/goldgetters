'use client';

import { useState } from 'react';
import {
  NumericHeatCell,
  SortableNumericHead,
  StickyTextCell,
  SortableStickyHead,
  type SortDirection,
} from '@/components/goldgetters/design/data-table';
import { BodyText } from '@/components/goldgetters/design/typography';
import { Table, TableBody, TableHeader, TableRow } from '@/components/ui/table';
import {
  computeGoalDiffRatio,
  computeRatio,
  computeVenueTableMetrics,
  formatAverage,
  formatShortDate,
  formatWinPercentage,
  getAverage,
  getMedalForValue,
  sortVenues,
  type VenuesSortKey,
} from '@/lib/statistics-presentation';
import type { PublicVenueStatsRow } from './data';

export function VenuesTable({
  venues,
  emptyMessage,
}: {
  venues: readonly PublicVenueStatsRow[];
  emptyMessage: string;
}) {
  const [sortKey, setSortKey] = useState<VenuesSortKey>('winRate');
  const [sortDirection, setSortDirection] = useState<SortDirection>('desc');

  if (venues.length === 0) {
    return (
      <BodyText size="base" tone="muted">
        {emptyMessage}
      </BodyText>
    );
  }

  const handleSort = (nextKey: VenuesSortKey) => {
    if (sortKey === nextKey) {
      setSortDirection((prev) => (prev === 'desc' ? 'asc' : 'desc'));
      return;
    }
    setSortKey(nextKey);
    setSortDirection(nextKey === 'venueName' ? 'asc' : 'desc');
  };

  const sortedVenues = sortVenues(venues, sortKey, sortDirection);
  const getDirection = (key: VenuesSortKey): SortDirection | null =>
    sortKey === key ? sortDirection : null;
  const { medalMaps, maxValues } = computeVenueTableMetrics(venues);

  return (
    <Table>
      <TableHeader>
        <TableRow>
          <SortableStickyHead
            sortDirection={getDirection('venueName')}
            onSort={() => handleSort('venueName')}
          >
            Zaal
          </SortableStickyHead>
          <SortableNumericHead
            title="Wedstr."
            sortDirection={getDirection('matchCount')}
            onSort={() => handleSort('matchCount')}
          >
            Wed.
          </SortableNumericHead>
          <SortableNumericHead
            title="Winst"
            sortDirection={getDirection('wins')}
            onSort={() => handleSort('wins')}
          >
            W
          </SortableNumericHead>
          <SortableNumericHead
            title="Gelijk"
            sortDirection={getDirection('draws')}
            onSort={() => handleSort('draws')}
          >
            G
          </SortableNumericHead>
          <SortableNumericHead
            title="Verlies"
            sortDirection={getDirection('losses')}
            onSort={() => handleSort('losses')}
          >
            V
          </SortableNumericHead>
          <SortableNumericHead
            sortDirection={getDirection('goalsFor')}
            onSort={() => handleSort('goalsFor')}
          >
            D+
          </SortableNumericHead>
          <SortableNumericHead
            sortDirection={getDirection('goalsAgainst')}
            onSort={() => handleSort('goalsAgainst')}
          >
            D-
          </SortableNumericHead>
          <SortableNumericHead
            title="Saldo"
            sortDirection={getDirection('goalDifference')}
            onSort={() => handleSort('goalDifference')}
          >
            +/-
          </SortableNumericHead>
          <SortableNumericHead
            title="Winst %"
            sortDirection={getDirection('winRate')}
            onSort={() => handleSort('winRate')}
          >
            W%
          </SortableNumericHead>
          <SortableNumericHead
            title="D+ gem."
            sortDirection={getDirection('goalsForAvg')}
            onSort={() => handleSort('goalsForAvg')}
          >
            D+/w
          </SortableNumericHead>
          <SortableNumericHead
            title="D- gem."
            sortDirection={getDirection('goalsAgainstAvg')}
            onSort={() => handleSort('goalsAgainstAvg')}
          >
            D-/w
          </SortableNumericHead>
          <SortableNumericHead
            title="Saldo gem."
            sortDirection={getDirection('goalDifferenceAvg')}
            onSort={() => handleSort('goalDifferenceAvg')}
          >
            ±/w
          </SortableNumericHead>
          <SortableNumericHead
            sortDirection={getDirection('lastPlayedAt')}
            onSort={() => handleSort('lastPlayedAt')}
          >
            Laatst
          </SortableNumericHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {sortedVenues.map((venue) => {
          const goalDiff = venue.goalsFor - venue.goalsAgainst;
          const winRate = getAverage(venue.wins, venue.matchCount);
          const goalsForAvg = getAverage(venue.goalsFor, venue.matchCount);
          const goalsAgainstAvg = getAverage(
            venue.goalsAgainst,
            venue.matchCount,
          );
          const goalDiffAvg = getAverage(goalDiff, venue.matchCount);

          return (
            <TableRow key={String(venue.venueId)}>
              <StickyTextCell title={venue.venueName}>
                {venue.venueName}
              </StickyTextCell>
              <NumericHeatCell
                ratio={computeRatio(venue.matchCount, maxValues.matchCount)}
                isZero={venue.matchCount === 0}
                medal={getMedalForValue(venue.matchCount, medalMaps.matchCount)}
              >
                {venue.matchCount}
              </NumericHeatCell>
              <NumericHeatCell
                ratio={computeRatio(venue.wins, maxValues.wins)}
                isZero={venue.wins === 0}
                medal={getMedalForValue(venue.wins, medalMaps.wins)}
              >
                {venue.wins}
              </NumericHeatCell>
              <NumericHeatCell
                ratio={computeRatio(venue.draws, maxValues.draws)}
                isZero={venue.draws === 0}
                medal={getMedalForValue(venue.draws, medalMaps.draws)}
              >
                {venue.draws}
              </NumericHeatCell>
              <NumericHeatCell
                ratio={computeRatio(venue.losses, maxValues.losses)}
                tone="inverted"
                isZero={venue.losses === 0}
              >
                {venue.losses}
              </NumericHeatCell>
              <NumericHeatCell
                ratio={computeRatio(venue.goalsFor, maxValues.goalsFor)}
                isZero={venue.goalsFor === 0}
                medal={getMedalForValue(venue.goalsFor, medalMaps.goalsFor)}
              >
                {venue.goalsFor}
              </NumericHeatCell>
              <NumericHeatCell
                ratio={computeRatio(venue.goalsAgainst, maxValues.goalsAgainst)}
                tone="inverted"
                isZero={venue.goalsAgainst === 0}
              >
                {venue.goalsAgainst}
              </NumericHeatCell>
              <NumericHeatCell
                ratio={computeGoalDiffRatio(
                  goalDiff,
                  maxValues.positiveGoalDiff,
                  maxValues.negativeGoalDiff,
                )}
                tone={goalDiff < 0 ? 'negative' : 'performance'}
                isZero={goalDiff === 0}
                medal={getMedalForValue(goalDiff, medalMaps.goalDifference)}
              >
                {goalDiff}
              </NumericHeatCell>
              <NumericHeatCell
                ratio={computeRatio(winRate, maxValues.winRate)}
                isZero={winRate === 0}
                medal={getMedalForValue(winRate, medalMaps.winRate)}
              >
                {formatWinPercentage(venue.wins, venue.matchCount)}
              </NumericHeatCell>
              <NumericHeatCell
                ratio={computeRatio(goalsForAvg, maxValues.goalsForAvg)}
                isZero={goalsForAvg === 0}
                medal={getMedalForValue(goalsForAvg, medalMaps.goalsForAvg)}
              >
                {formatAverage(venue.goalsFor, venue.matchCount)}
              </NumericHeatCell>
              <NumericHeatCell
                ratio={computeRatio(goalsAgainstAvg, maxValues.goalsAgainstAvg)}
                tone="inverted"
                isZero={goalsAgainstAvg === 0}
              >
                {formatAverage(venue.goalsAgainst, venue.matchCount)}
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
                {formatAverage(goalDiff, venue.matchCount)}
              </NumericHeatCell>
              <NumericHeatCell isZero={venue.lastPlayedAt === null}>
                {formatShortDate(venue.lastPlayedAt)}
              </NumericHeatCell>
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
}
