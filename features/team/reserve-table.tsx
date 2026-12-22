'use client';

import { useState } from 'react';
import {
  FilterTabs,
  type FilterTabOption,
} from '@/components/goldgetters/design/filter-tabs';
import { MediaFrame } from '@/components/goldgetters/design/media-frame';
import { TenureProgressBar } from '@/components/goldgetters/design/roster-card';
import {
  BodyText,
  DisplayTitle,
} from '@/components/goldgetters/design/typography';
import { GoldgettersGrid } from '@/components/goldgetters/layout/grid';
import { GoldgettersStack } from '@/components/goldgetters/layout/stack';
import { GoldgettersToolbar } from '@/components/goldgetters/layout/toolbar';
import { Badge } from '@/components/ui/badge';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { formatElapsedDuration } from '@/lib/date-formatting';
import type { PublicPlayerPosition, PublicTeamPlayer } from './data';

type PositionFilter = 'all' | PublicPlayerPosition;

const POSITION_LABELS: Record<PublicPlayerPosition, string> = {
  goalkeeper: 'Doelman',
  outfield: 'Veldspeler',
};

const FILTER_OPTIONS: FilterTabOption<PositionFilter>[] = [
  { value: 'all', label: 'Alle' },
  { value: 'outfield', label: 'Veldspeler' },
  { value: 'goalkeeper', label: 'Doelman' },
];

export function ReserveTable({
  players,
  currentYear,
  longestTenure,
}: {
  players: PublicTeamPlayer[];
  currentYear: number;
  longestTenure: number;
}) {
  const [filter, setFilter] = useState<PositionFilter>('all');

  const filtered =
    filter === 'all'
      ? players
      : players.filter((player) => player.position === filter);

  return (
    <section aria-labelledby="team-reserve-heading">
      <GoldgettersStack gap="md">
        <GoldgettersToolbar>
          <GoldgettersGrid columns="trailingAuto" align="center" gap="sm">
            <DisplayTitle asChild size="panel">
              <h2 id="team-reserve-heading">Aanvullende selectie</h2>
            </DisplayTitle>
            <Badge variant="outline">{filtered.length}</Badge>
          </GoldgettersGrid>

          <FilterTabs
            ariaLabel="Filter aanvullende selectie op positie"
            onValueChange={setFilter}
            options={FILTER_OPTIONS}
            value={filter}
          />
        </GoldgettersToolbar>

        {filtered.length === 0 ? (
          <BodyText size="base" tone="muted">
            Geen spelers gevonden.
          </BodyText>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Speler</TableHead>
                <TableHead>Positie</TableHead>
                <TableHead>Lid sinds</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((player) => {
                const tenure =
                  player.joinedYear !== null
                    ? Math.max(0, currentYear - player.joinedYear)
                    : null;
                const tenureLabel = formatElapsedDuration(player, currentYear);
                return (
                  <TableRow key={String(player.id)}>
                    <TableCell>
                      <GoldgettersGrid
                        columns="leadingAuto"
                        align="center"
                        gap="sm"
                      >
                        <MediaFrame
                          fallbackLabel={player.initials}
                          image={player.photo}
                          sizes="36px"
                          variant="avatar"
                        />
                        <BodyText size="detail">{player.name}</BodyText>
                      </GoldgettersGrid>
                    </TableCell>
                    <TableCell>
                      <BodyText size="detail" tone="muted">
                        {player.position
                          ? POSITION_LABELS[player.position]
                          : '—'}
                      </BodyText>
                    </TableCell>
                    <TableCell>
                      {player.joinedYear !== null &&
                      tenure !== null &&
                      tenureLabel !== null ? (
                        <GoldgettersStack gap="sm">
                          <BodyText size="detail" tone="muted">
                            {tenureLabel}
                          </BodyText>
                          <TenureProgressBar
                            label={`${player.name}: ${tenureLabel} lid sinds ${player.joinedYear}`}
                            max={Math.max(longestTenure, 1)}
                            value={tenure}
                          />
                        </GoldgettersStack>
                      ) : (
                        <BodyText size="detail" tone="muted">
                          —
                        </BodyText>
                      )}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
      </GoldgettersStack>
    </section>
  );
}
