'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useId, useState, type CSSProperties } from 'react';
import { GoldgettersBadge } from '@/components/goldgetters/design/badge';
import { GoldgettersButton } from '@/components/goldgetters/design/button';
import {
  FilterTabPanel,
  FilterTabs,
  getFilterTabId,
} from '@/components/goldgetters/design/filter-tabs';
import { BodyText, MonoText } from '@/components/goldgetters/design/typography';
import { GoldgettersStack } from '@/components/goldgetters/layout/stack';
import type { PublicAssistPairRow } from '@/lib/statistics';

const EMPTY_MAX_VALUE = 1;
const MATRIX_ROW_HEADER_WIDTH_REM = 9;
const MATRIX_DATA_COLUMN_WIDTH_REM = 3;
const DEFAULT_DUO_LIMIT = 10;
const PODIUM_COUNT = 3;
const INITIALS_LENGTH = 2;
const PERCENT_SCALE = 100;
const DUO_AVATAR_PX = 32;
const MATRIX_AVATAR_PX = 20;
const SILVER_RANK = 2;
const BRONZE_RANK = 3;

type AssistView = 'duos' | 'matrix';

type MatrixPlayer = {
  name: string;
  photo: { src: string; alt: string } | null;
};

function getCellValueLabel(count: number, isUnassistedGoal: boolean): string {
  if (isUnassistedGoal) {
    return count === 1 ? 'goal zonder assist' : 'goals zonder assist';
  }
  return count === 1 ? 'assist' : 'assists';
}

function getPlayerInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) {
    return '?';
  }
  if (parts.length === 1) {
    return parts[0].slice(0, INITIALS_LENGTH).toUpperCase();
  }
  return `${parts[0].charAt(0)}${parts[parts.length - 1].charAt(0)}`.toUpperCase();
}

function getShortName(name: string): string {
  const first = name.trim().split(/\s+/)[0];
  return first || name;
}

type ReciprocalDuo = {
  key: string;
  firstId: string;
  firstName: string;
  firstPhoto: { src: string; alt: string } | null;
  secondId: string;
  secondName: string;
  secondPhoto: { src: string; alt: string } | null;
  firstToSecond: number;
  secondToFirst: number;
  total: number;
};

type RankedReciprocalDuo = ReciprocalDuo & {
  rank: number;
  isTied: boolean;
  sharePercent: number;
};

function buildReciprocalDuos(
  pairs: readonly PublicAssistPairRow[],
): RankedReciprocalDuo[] {
  const assistedPairs = pairs.filter((pair) => pair.passerId !== pair.scorerId);
  const totalAssistedGoals = assistedPairs.reduce(
    (sum, pair) => sum + pair.count,
    0,
  );
  const duos = assistedPairs.reduce<Record<string, ReciprocalDuo>>(
    (currentDuos, pair) => {
      const [firstId, secondId] = [pair.passerId, pair.scorerId].toSorted();
      const key = `${firstId}::${secondId}`;
      const firstIsPasser = pair.passerId === firstId;
      const current = currentDuos[key] ?? {
        key,
        firstId,
        firstName: firstIsPasser ? pair.passerName : pair.scorerName,
        firstPhoto: firstIsPasser
          ? (pair.passerPhoto ?? null)
          : (pair.scorerPhoto ?? null),
        secondId,
        secondName: firstIsPasser ? pair.scorerName : pair.passerName,
        secondPhoto: firstIsPasser
          ? (pair.scorerPhoto ?? null)
          : (pair.passerPhoto ?? null),
        firstToSecond: 0,
        secondToFirst: 0,
        total: 0,
      };
      const firstToSecond =
        current.firstToSecond + (firstIsPasser ? pair.count : 0);
      const secondToFirst =
        current.secondToFirst + (firstIsPasser ? 0 : pair.count);
      return {
        ...currentDuos,
        [key]: {
          ...current,
          firstToSecond,
          secondToFirst,
          total: firstToSecond + secondToFirst,
        },
      };
    },
    {},
  );

  const sorted = Object.values(duos).toSorted(
    (first, second) =>
      second.total - first.total ||
      first.firstName.localeCompare(second.firstName, 'nl-BE') ||
      first.secondName.localeCompare(second.secondName, 'nl-BE'),
  );

  const countByTotal = sorted.reduce<Record<number, number>>(
    (acc, duo) => ({ ...acc, [duo.total]: (acc[duo.total] ?? 0) + 1 }),
    {},
  );

  return sorted.map((duo) => {
    const rank = sorted.findIndex((entry) => entry.total === duo.total) + 1;
    const sharePercent =
      totalAssistedGoals > 0
        ? Math.round((duo.total / totalAssistedGoals) * PERCENT_SCALE)
        : 0;
    return {
      ...duo,
      rank,
      isTied: (countByTotal[duo.total] ?? 0) > 1,
      sharePercent,
    };
  });
}

function getAvatarRingClass(
  size: 'matrix' | 'duo',
  highlight: boolean,
): string {
  if (size !== 'duo') {
    return '';
  }
  return highlight ? 'ring-2 ring-brand-accent/70' : 'ring-1 ring-brand-border';
}

function getPlayerLinkGapClass(compact: boolean, isDuo: boolean): string {
  if (compact) {
    return 'flex-col justify-end gap-1';
  }
  return isDuo ? 'gap-2' : 'gap-1.5';
}

function getPlayerNameClass(compact: boolean, isDuo: boolean): string {
  if (compact) {
    return '[writing-mode:vertical-rl] rotate-180 text-[11px] leading-none sm:text-xs';
  }
  return isDuo
    ? 'min-w-0 truncate text-sm font-medium'
    : 'min-w-0 truncate text-[11px] sm:text-xs';
}

function PlayerAvatar({
  player,
  size = 'matrix',
  highlight = false,
}: {
  player: MatrixPlayer;
  size?: 'matrix' | 'duo';
  highlight?: boolean;
}) {
  const dimension = size === 'duo' ? DUO_AVATAR_PX : MATRIX_AVATAR_PX;
  const sizeClass = size === 'duo' ? 'size-8' : 'size-5';
  const ringClass = getAvatarRingClass(size, highlight);

  if (player.photo) {
    return (
      <Image
        src={player.photo.src}
        alt={player.photo.alt}
        width={dimension}
        height={dimension}
        unoptimized
        className={`${sizeClass} ${ringClass} shrink-0 rounded-full object-cover object-top`}
      />
    );
  }

  const initials = getPlayerInitials(player.name);
  if (size === 'duo') {
    return (
      <span
        aria-hidden="true"
        className={`${sizeClass} ${ringClass} flex shrink-0 items-center justify-center rounded-full font-display text-xs font-semibold tracking-tight ${
          highlight
            ? 'bg-brand-gold-tint text-brand-gold-ink'
            : 'bg-brand-surface-subtle text-brand-ink'
        }`}
      >
        {initials}
      </span>
    );
  }

  return (
    <span
      aria-hidden="true"
      className="flex size-5 shrink-0 items-center justify-center rounded-full bg-brand-surface-warm text-[10px] font-semibold"
    >
      {player.name.slice(0, 1)}
    </span>
  );
}

function PlayerLink({
  id,
  player,
  compact = false,
  variant = 'matrix',
  highlight = false,
}: {
  id: string;
  player: MatrixPlayer;
  compact?: boolean;
  variant?: 'matrix' | 'duo';
  highlight?: boolean;
}) {
  const isDuo = variant === 'duo';
  return (
    <Link
      href={`/team/${id}`}
      title={player.name}
      aria-label={`Speler ${player.name}`}
      className={`flex min-w-0 items-center rounded-md text-brand-ink hover:text-brand-gold-ink hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${getPlayerLinkGapClass(compact, isDuo)}`}
    >
      <PlayerAvatar
        player={player}
        size={isDuo ? 'duo' : 'matrix'}
        highlight={highlight}
      />
      <span className={getPlayerNameClass(compact, isDuo)}>
        {isDuo ? getShortName(player.name) : player.name}
      </span>
    </Link>
  );
}

const HEAT_CLASSES = [
  'bg-brand-surface/25 text-brand-muted',
  'bg-brand-accent/10',
  'bg-brand-accent/20',
  'bg-brand-accent/35',
  'bg-brand-accent/50',
  'bg-brand-accent/70 text-brand-accent-foreground',
] as const;

function AssistMatrix({
  pairs,
  players: inputPlayers,
}: {
  pairs: readonly PublicAssistPairRow[];
  players: readonly { id: string; name: string }[];
}) {
  const playerEntries = [
    ...inputPlayers.map(
      (player) => [player.id, { name: player.name, photo: null }] as const,
    ),
    ...pairs.flatMap((pair) => [
      [
        pair.passerId,
        { name: pair.passerName, photo: pair.passerPhoto },
      ] as const,
      [
        pair.scorerId,
        { name: pair.scorerName, photo: pair.scorerPhoto },
      ] as const,
    ]),
  ];
  const playersById = playerEntries.reduce<
    Record<string, MatrixPlayer | undefined>
  >(
    (current, [id, player]) => ({
      ...current,
      [id]: {
        name: player.name,
        photo: player.photo ?? current[id]?.photo ?? null,
      },
    }),
    {},
  );
  const sortedPlayers = Object.entries(playersById)
    .flatMap(([id, player]) => (player ? [[id, player] as const] : []))
    .toSorted(([, first], [, second]) =>
      first.name.localeCompare(second.name, 'nl-BE'),
    );
  const counts = new Map(
    pairs.map((pair) => [`${pair.passerId}->${pair.scorerId}`, pair.count]),
  );
  const max = Math.max(...pairs.map((pair) => pair.count), EMPTY_MAX_VALUE);

  return (
    <GoldgettersStack gap="sm">
      <h3 className="font-display text-lg font-semibold text-brand-ink">
        Assistmatrix
      </h3>
      <BodyText size="detail" tone="muted">
        Aangever staat op de rij; doelpuntenmaker staat op de kolom. Een cel op
        de diagonaal (omrand) telt goals zonder assist. Elke cel toont het
        exacte aantal.
      </BodyText>
      <div
        aria-label="Assistmatrix, horizontaal scrollbaar"
        className="w-full max-w-full overflow-x-auto rounded-md border border-brand-border focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        role="region"
        style={
          {
            '--matrix-min-width': `${MATRIX_ROW_HEADER_WIDTH_REM + sortedPlayers.length * MATRIX_DATA_COLUMN_WIDTH_REM}rem`,
          } as CSSProperties
        }
        tabIndex={0}
      >
        <table
          className="w-full min-w-[max(100%,var(--matrix-min-width))] table-fixed border-separate border-spacing-0 text-xs"
          aria-label="Assistmatrix: aangever per doelpuntenmaker"
        >
          <colgroup>
            <col className="w-32 sm:w-36" />
            {sortedPlayers.map(([id]) => (
              <col key={id} />
            ))}
          </colgroup>
          <thead>
            <tr>
              <th
                scope="col"
                className="sticky left-0 z-20 w-32 border-b border-r border-brand-border bg-brand-surface p-1 text-left sm:w-36 sm:p-2"
              >
                Aangever ↓
              </th>
              {sortedPlayers.map(([id, player]) => (
                <th
                  key={id}
                  scope="col"
                  className="h-24 border-b border-brand-border bg-brand-surface p-0.5 text-center align-bottom sm:h-32 sm:p-1"
                >
                  <PlayerLink id={id} player={player} compact />
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {sortedPlayers.map(([passerId, passer]) => (
              <tr key={passerId}>
                <th
                  scope="row"
                  className="sticky left-0 z-10 border-b border-r border-brand-border bg-brand-surface p-1 text-left sm:p-1.5"
                >
                  <PlayerLink id={passerId} player={passer} />
                </th>
                {sortedPlayers.map(([scorerId, scorer]) => {
                  const count = counts.get(`${passerId}->${scorerId}`) ?? 0;
                  const isUnassistedGoal = passerId === scorerId;
                  const intensity =
                    count === 0
                      ? 0
                      : Math.min(
                          Math.ceil((count / max) * (HEAT_CLASSES.length - 1)),
                          HEAT_CLASSES.length - 1,
                        );
                  return (
                    <td
                      key={scorerId}
                      className={`border-b border-brand-border px-0 py-2 text-center font-mono text-[11px] tabular-nums sm:text-xs ${HEAT_CLASSES[intensity]} ${isUnassistedGoal ? 'ring-1 ring-inset ring-brand-outline/60' : ''}`}
                    >
                      <span className="sr-only">
                        {passer.name} naar {scorer.name}: {count}{' '}
                        {getCellValueLabel(count, isUnassistedGoal)}
                      </span>
                      <span aria-hidden="true">{count}</span>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </GoldgettersStack>
  );
}

function getRankBadgeClass(rank: number): string {
  if (rank === 1) {
    return 'bg-brand-accent text-brand-accent-foreground';
  }
  if (rank === SILVER_RANK) {
    return 'bg-brand-surface-subtle text-brand-ink ring-1 ring-brand-outline/60';
  }
  if (rank === BRONZE_RANK) {
    return 'bg-brand-gold-tint text-brand-gold-ink ring-1 ring-brand-gold-ink/30';
  }
  return 'text-brand-muted';
}

function getPodiumCardClass(rank: number): string {
  if (rank === 1) {
    return 'border-brand-accent/70 bg-brand-gold-tint/30';
  }
  if (rank === SILVER_RANK) {
    return 'border-brand-outline/60 bg-brand-surface-subtle/50';
  }
  return 'border-brand-gold-ink/30 bg-brand-surface-warm';
}

function DirectionalityBar({ duo }: { duo: RankedReciprocalDuo }) {
  const firstShort = getShortName(duo.firstName);
  const secondShort = getShortName(duo.secondName);
  const firstPercent =
    duo.total > 0
      ? Math.round((duo.firstToSecond / duo.total) * PERCENT_SCALE)
      : 0;
  const secondPercent = PERCENT_SCALE - firstPercent;

  return (
    <div className="flex flex-col gap-1.5">
      <div
        aria-hidden="true"
        className="flex h-2 w-full overflow-hidden rounded-full bg-brand-surface-subtle"
      >
        {firstPercent > 0 ? (
          <span
            className="h-full w-[var(--duo-bar-width)] bg-brand-accent transition-all duration-150 ease-state-change"
            style={{ '--duo-bar-width': `${firstPercent}%` } as CSSProperties}
          />
        ) : null}
        {secondPercent > 0 ? (
          <span
            className="h-full w-[var(--duo-bar-width)] bg-brand-ink/75 transition-all duration-150 ease-state-change"
            style={{ '--duo-bar-width': `${secondPercent}%` } as CSSProperties}
          />
        ) : null}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs tabular-nums">
        <span
          className={
            duo.firstToSecond > 0
              ? 'font-medium text-brand-ink'
              : 'text-brand-muted'
          }
        >
          <span
            aria-hidden="true"
            className="mr-1.5 inline-block size-2 rounded-full bg-brand-accent align-middle"
          />
          {firstShort}→{secondShort} {duo.firstToSecond}
        </span>
        <span
          className={
            duo.secondToFirst > 0
              ? 'font-medium text-brand-ink'
              : 'text-brand-muted'
          }
        >
          {secondShort}→{firstShort} {duo.secondToFirst}
          <span
            aria-hidden="true"
            className="ml-1.5 inline-block size-2 rounded-full bg-brand-ink/75 align-middle"
          />
        </span>
      </div>
      <span className="sr-only">
        {duo.firstName} naar {duo.secondName}: {duo.firstToSecond}{' '}
        {getCellValueLabel(duo.firstToSecond, false)}, {duo.secondName} naar{' '}
        {duo.firstName}: {duo.secondToFirst}{' '}
        {getCellValueLabel(duo.secondToFirst, false)}
      </span>
    </div>
  );
}

function RankLabel({
  rank,
  isTied,
  podium,
}: {
  rank: number;
  isTied: boolean;
  podium: boolean;
}) {
  const label = isTied ? `Gedeelde rang ${rank}` : `Rang ${rank}`;
  const text = isTied ? `=${rank}` : `${rank}.`;

  if (podium) {
    return (
      <span
        aria-label={label}
        className={`inline-flex h-6 min-w-7 shrink-0 items-center justify-center rounded-sm px-1.5 font-mono text-xs font-semibold tabular-nums ${getRankBadgeClass(rank)}`}
      >
        {text}
      </span>
    );
  }

  return (
    <span
      aria-label={label}
      className="w-8 shrink-0 font-mono text-xs font-medium tabular-nums text-brand-muted"
    >
      {text}
    </span>
  );
}

function DuoCard({
  duo,
  podium = false,
}: {
  duo: RankedReciprocalDuo;
  podium?: boolean;
}) {
  const isFirst = duo.rank === 1;
  return (
    <li
      className={`flex min-w-0 flex-col gap-3 rounded-lg border p-3.5 ${
        podium
          ? getPodiumCardClass(duo.rank)
          : 'border-brand-border bg-brand-surface'
      }`}
    >
      <div className="flex min-w-0 items-start justify-between gap-3">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <RankLabel rank={duo.rank} isTied={duo.isTied} podium={podium} />
          {duo.sharePercent > 0 ? (
            <GoldgettersBadge tone="subtle" className="font-mono tabular-nums">
              {duo.sharePercent}% van assists
            </GoldgettersBadge>
          ) : null}
        </div>
        <MonoText
          className={`shrink-0 text-right font-semibold tabular-nums text-brand-ink ${
            podium ? 'text-2xl leading-none' : 'text-lg leading-none'
          }`}
        >
          {duo.total}
        </MonoText>
      </div>

      <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1.5">
        <PlayerLink
          id={duo.firstId}
          player={{ name: duo.firstName, photo: duo.firstPhoto }}
          variant="duo"
          highlight={isFirst}
        />
        <span aria-hidden="true" className="shrink-0 text-brand-muted">
          ↔
        </span>
        <PlayerLink
          id={duo.secondId}
          player={{ name: duo.secondName, photo: duo.secondPhoto }}
          variant="duo"
          highlight={isFirst}
        />
      </div>

      <DirectionalityBar duo={duo} />
    </li>
  );
}

function ReciprocalDuoList({
  pairs,
}: {
  pairs: readonly PublicAssistPairRow[];
}) {
  const [showAll, setShowAll] = useState(false);
  const duos = buildReciprocalDuos(pairs);
  if (duos.length === 0) {
    return null;
  }

  const hasMore = duos.length > DEFAULT_DUO_LIMIT;
  const visibleDuos = showAll ? duos : duos.slice(0, DEFAULT_DUO_LIMIT);
  const podiumDuos = visibleDuos.slice(0, PODIUM_COUNT);
  const remainingDuos = visibleDuos.slice(PODIUM_COUNT);

  return (
    <GoldgettersStack gap="md">
      <div className="flex flex-col gap-1">
        <h3 className="font-display text-lg font-semibold text-brand-ink">
          Duo&apos;s samengeteld
        </h3>
        <BodyText size="detail" tone="muted">
          Beide assist-richtingen samengeteld; goals zonder assist staan in het
          tabblad Assistmatrix.
        </BodyText>
      </div>

      <ol
        aria-label="Top duo's met samengetelde assists"
        className="grid grid-cols-1 gap-3 md:grid-cols-3"
      >
        {podiumDuos.map((duo) => (
          <DuoCard key={duo.key} duo={duo} podium />
        ))}
      </ol>

      {remainingDuos.length > 0 ? (
        <ol
          aria-label="Overige duo's met samengetelde assists"
          start={PODIUM_COUNT + 1}
          className="grid grid-cols-1 gap-3 md:grid-cols-2"
        >
          {remainingDuos.map((duo) => (
            <DuoCard key={duo.key} duo={duo} />
          ))}
        </ol>
      ) : null}

      {hasMore ? (
        <div>
          <GoldgettersButton
            type="button"
            tone="secondary"
            aria-expanded={showAll}
            onClick={() => setShowAll((current) => !current)}
          >
            {showAll
              ? `Toon top ${DEFAULT_DUO_LIMIT}`
              : `Toon alle ${duos.length}`}
          </GoldgettersButton>
        </div>
      ) : null}
    </GoldgettersStack>
  );
}

export function AssistNetworkDisplay({
  pairs,
  players,
  emptyMessage,
}: {
  pairs: readonly PublicAssistPairRow[];
  players: readonly { id: string; name: string }[];
  emptyMessage: string;
}) {
  const [view, setView] = useState<AssistView>('duos');
  const idPrefix = useId();

  if (pairs.length === 0) {
    return (
      <BodyText size="base" tone="muted">
        {emptyMessage}
      </BodyText>
    );
  }

  const duos = buildReciprocalDuos(pairs);
  const hasDuos = duos.length > 0;
  const activeView: AssistView = hasDuos ? view : 'matrix';
  const duosPanelId = `${idPrefix}-panel-duos`;
  const matrixPanelId = `${idPrefix}-panel-matrix`;

  if (!hasDuos) {
    return (
      <GoldgettersStack gap="lg">
        <AssistMatrix pairs={pairs} players={players} />
      </GoldgettersStack>
    );
  }

  return (
    <GoldgettersStack gap="lg">
      <FilterTabs
        ariaLabel="Weergave voor assists"
        getPanelId={(tab) => (tab === 'duos' ? duosPanelId : matrixPanelId)}
        idPrefix={idPrefix}
        onValueChange={setView}
        options={[
          { value: 'duos', label: "Duo's" },
          { value: 'matrix', label: 'Assistmatrix' },
        ]}
        value={activeView}
      />

      {activeView === 'duos' ? (
        <FilterTabPanel
          id={duosPanelId}
          labelledBy={getFilterTabId(idPrefix, 'duos')}
        >
          <ReciprocalDuoList pairs={pairs} />
        </FilterTabPanel>
      ) : (
        <FilterTabPanel
          id={matrixPanelId}
          labelledBy={getFilterTabId(idPrefix, 'matrix')}
        >
          <AssistMatrix pairs={pairs} players={players} />
        </FilterTabPanel>
      )}
    </GoldgettersStack>
  );
}
