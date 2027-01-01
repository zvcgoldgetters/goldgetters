'use client';

import { GoldgettersToolbarGroup } from '@/components/goldgetters/layout/toolbar';

import { useState } from 'react';
import {
  NumericHeatCell,
  SortableNumericHead,
  SortableStickyHead,
  StickyTextCell,
  type SortDirection,
} from '@/components/goldgetters/design/data-table';
import { BodyText, MonoText } from '@/components/goldgetters/design/typography';
import { Table, TableBody, TableHeader, TableRow } from '@/components/ui/table';
import {
  computePlayerTableMetrics,
  computeRatio,
  formatAverage,
  getAverage,
  getMedalForValue,
  sortPlayers,
  type ScorersSortKey,
} from '@/lib/statistics-presentation';
import type { PublicPlayerStatsRow } from './data';

function PlayerCell({
  name,
  shirtNumber,
}: {
  name: string;
  shirtNumber: number | null;
}) {
  return (
    <StickyTextCell>
      <GoldgettersToolbarGroup>
        <span>{name}</span>
        {shirtNumber !== null ? (
          <MonoText size="compact" tone="muted">
            #{shirtNumber}
          </MonoText>
        ) : null}
      </GoldgettersToolbarGroup>
    </StickyTextCell>
  );
}

export function ScorersTable({
  players,
  emptyMessage,
}: {
  players: readonly PublicPlayerStatsRow[];
  emptyMessage: string;
}) {
  const [sortKey, setSortKey] = useState<ScorersSortKey>('total');
  const [sortDirection, setSortDirection] = useState<SortDirection>('desc');

  if (players.length === 0) {
    return (
      <BodyText size="base" tone="muted">
        {emptyMessage}
      </BodyText>
    );
  }

  const handleSort = (nextKey: ScorersSortKey) => {
    if (sortKey === nextKey) {
      setSortDirection((prev) => (prev === 'desc' ? 'asc' : 'desc'));
      return;
    }
    setSortKey(nextKey);
    setSortDirection(nextKey === 'playerName' ? 'asc' : 'desc');
  };

  const sortedPlayers = sortPlayers(players, sortKey, sortDirection);
  const getDirection = (key: ScorersSortKey): SortDirection | null =>
    sortKey === key ? sortDirection : null;
  const { medalMaps, maxValues } = computePlayerTableMetrics(players);

  return (
    <Table>
      <TableHeader>
        <TableRow>
          <SortableStickyHead
            sortDirection={getDirection('playerName')}
            onSort={() => handleSort('playerName')}
          >
            Speler
          </SortableStickyHead>
          <SortableNumericHead
            sortDirection={getDirection('appearances')}
            onSort={() => handleSort('appearances')}
          >
            Wedstr.
          </SortableNumericHead>
          <SortableNumericHead
            sortDirection={getDirection('goals')}
            onSort={() => handleSort('goals')}
          >
            Doelpunten
          </SortableNumericHead>
          <SortableNumericHead
            sortDirection={getDirection('assists')}
            onSort={() => handleSort('assists')}
          >
            Assists
          </SortableNumericHead>
          <SortableNumericHead
            sortDirection={getDirection('total')}
            onSort={() => handleSort('total')}
          >
            Totaal
          </SortableNumericHead>
          <SortableNumericHead
            sortDirection={getDirection('goalsAvg')}
            onSort={() => handleSort('goalsAvg')}
          >
            Doelp. gem.
          </SortableNumericHead>
          <SortableNumericHead
            sortDirection={getDirection('assistsAvg')}
            onSort={() => handleSort('assistsAvg')}
          >
            Assist gem.
          </SortableNumericHead>
          <SortableNumericHead
            sortDirection={getDirection('totalAvg')}
            onSort={() => handleSort('totalAvg')}
          >
            Totaal gem.
          </SortableNumericHead>
          <SortableNumericHead
            sortDirection={getDirection('yellowCards')}
            onSort={() => handleSort('yellowCards')}
          >
            Geel
          </SortableNumericHead>
          <SortableNumericHead
            sortDirection={getDirection('redCards')}
            onSort={() => handleSort('redCards')}
          >
            Rood
          </SortableNumericHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {sortedPlayers.map((player) => {
          const total = player.goals + player.assists;
          const goalsAvg = getAverage(player.goals, player.appearances);
          const assistsAvg = getAverage(player.assists, player.appearances);
          const totalAvg = getAverage(total, player.appearances);

          return (
            <TableRow key={String(player.playerId)}>
              <PlayerCell
                name={player.playerName}
                shirtNumber={player.shirtNumber}
              />
              <NumericHeatCell
                ratio={computeRatio(player.appearances, maxValues.appearances)}
                isZero={player.appearances === 0}
                medal={getMedalForValue(
                  player.appearances,
                  medalMaps.appearances,
                )}
              >
                {player.appearances}
              </NumericHeatCell>
              <NumericHeatCell
                ratio={computeRatio(player.goals, maxValues.goals)}
                isZero={player.goals === 0}
                medal={getMedalForValue(player.goals, medalMaps.goals)}
              >
                {player.goals}
              </NumericHeatCell>
              <NumericHeatCell
                ratio={computeRatio(player.assists, maxValues.assists)}
                isZero={player.assists === 0}
                medal={getMedalForValue(player.assists, medalMaps.assists)}
              >
                {player.assists}
              </NumericHeatCell>
              <NumericHeatCell
                ratio={computeRatio(total, maxValues.total)}
                isZero={total === 0}
                medal={getMedalForValue(total, medalMaps.total)}
              >
                {total}
              </NumericHeatCell>
              <NumericHeatCell
                ratio={computeRatio(goalsAvg, maxValues.goalsAvg)}
                isZero={goalsAvg === 0}
                medal={getMedalForValue(goalsAvg, medalMaps.goalsAvg)}
              >
                {formatAverage(player.goals, player.appearances)}
              </NumericHeatCell>
              <NumericHeatCell
                ratio={computeRatio(assistsAvg, maxValues.assistsAvg)}
                isZero={assistsAvg === 0}
                medal={getMedalForValue(assistsAvg, medalMaps.assistsAvg)}
              >
                {formatAverage(player.assists, player.appearances)}
              </NumericHeatCell>
              <NumericHeatCell
                ratio={computeRatio(totalAvg, maxValues.totalAvg)}
                isZero={totalAvg === 0}
                medal={getMedalForValue(totalAvg, medalMaps.totalAvg)}
              >
                {formatAverage(total, player.appearances)}
              </NumericHeatCell>
              <NumericHeatCell
                ratio={computeRatio(player.yellowCards, maxValues.yellowCards)}
                tone="negative"
                isZero={player.yellowCards === 0}
              >
                {player.yellowCards}
              </NumericHeatCell>
              <NumericHeatCell
                ratio={computeRatio(player.redCards, maxValues.redCards)}
                tone="negative"
                isZero={player.redCards === 0}
              >
                {player.redCards}
              </NumericHeatCell>
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
}
