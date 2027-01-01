'use client';

import { useId, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { BodyText, MonoText } from '@/components/goldgetters/design/typography';
import { GoldgettersStack } from '@/components/goldgetters/layout/stack';
import type { PublicAssistPairRow } from '@/lib/statistics';

const INITIAL_NETWORK_EDGES = 8;
const SVG_SIZE = 520;
const HALF = 2;
const NODE_ORBIT_RADIUS = 224;
const NODE_RADIUS = 19;
const NODE_MIN_CENTER_DISTANCE = 46;
const SVG_NODE_MARGIN = 14;
const EDGE_START_PAD = 2;
const EDGE_END_PAD = 11;
const CURVE_OFFSET = 20;
const CURVE_LANE_STEP = 4;
const CURVE_LANE_COUNT = 4;
const MIN_STROKE_WIDTH = 1.5;
const MAX_STROKE_WIDTH = 5;
const DEFAULT_EDGE_OPACITY = 0.4;
const DIMMED_EDGE_OPACITY = 0.1;
const EMPTY_MAX_VALUE = 1;

type NetworkNode = {
  id: string;
  name: string;
  shortName: string;
  photo: { src: string; alt: string } | null;
  totalGiven: number;
  totalScored: number;
  cx: number;
  cy: number;
};

type NetworkEdge = {
  key: string;
  from: NetworkNode;
  to: NetworkNode;
  count: number;
  path: string;
  strokeWidth: number;
};

type ActiveNetworkTarget =
  { kind: 'pair'; key: string } | { kind: 'player'; id: string } | null;

function getEdgeOpacity(
  edge: NetworkEdge,
  target: ActiveNetworkTarget,
): number {
  if (target === null) {
    return DEFAULT_EDGE_OPACITY;
  }
  if (target.kind === 'pair') {
    return target.key === edge.key ? 1 : DIMMED_EDGE_OPACITY;
  }
  const isIncident = target.id === edge.from.id || target.id === edge.to.id;
  return isIncident ? 1 : DIMMED_EDGE_OPACITY;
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

function buildCurvedEdgePath(
  from: NetworkNode,
  to: NetworkNode,
  edgeIndex: number,
): string {
  const dx = to.cx - from.cx;
  const dy = to.cy - from.cy;
  const distance = Math.hypot(dx, dy) || 1;
  const ux = dx / distance;
  const uy = dy / distance;
  const startX = from.cx + ux * (NODE_RADIUS + EDGE_START_PAD);
  const startY = from.cy + uy * (NODE_RADIUS + EDGE_START_PAD);
  const endX = to.cx - ux * (NODE_RADIUS + EDGE_END_PAD);
  const endY = to.cy - uy * (NODE_RADIUS + EDGE_END_PAD);
  const midX = (startX + endX) / HALF;
  const midY = (startY + endY) / HALF;
  const curveOffset =
    CURVE_OFFSET + (edgeIndex % CURVE_LANE_COUNT) * CURVE_LANE_STEP;
  const perpX = -uy * curveOffset;
  const perpY = ux * curveOffset;
  return `M ${startX.toFixed(1)} ${startY.toFixed(1)} Q ${(midX + perpX).toFixed(1)} ${(midY + perpY).toFixed(1)} ${endX.toFixed(1)} ${endY.toFixed(1)}`;
}

function getShortName(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length <= 1) {
    return name;
  }
  return `${parts[0]} ${parts[parts.length - 1][0]}.`;
}

function buildNetworkModel(pairs: readonly PublicAssistPairRow[]) {
  const selectedPairs = pairs.slice(0, INITIAL_NETWORK_EDGES);
  const allPlayerTotals = pairs.reduce<
    Record<
      string,
      | {
          name: string;
          photo: { src: string; alt: string } | null;
          totalGiven: number;
          totalScored: number;
        }
      | undefined
    >
  >((current, pair) => {
    const passer = current[pair.passerId];
    const scorer = current[pair.scorerId];
    return {
      ...current,
      [pair.passerId]: {
        name: pair.passerName,
        photo: pair.passerPhoto ?? passer?.photo ?? null,
        totalGiven: (passer?.totalGiven ?? 0) + pair.count,
        totalScored: passer?.totalScored ?? 0,
      },
      [pair.scorerId]: {
        name: pair.scorerName,
        photo: pair.scorerPhoto ?? scorer?.photo ?? null,
        totalGiven: scorer?.totalGiven ?? 0,
        totalScored: (scorer?.totalScored ?? 0) + pair.count,
      },
    };
  }, {});
  const visiblePlayerIds = new Set(
    selectedPairs.flatMap((pair) => [pair.passerId, pair.scorerId]),
  );
  const rankedPlayers = Object.entries(allPlayerTotals)
    .flatMap(([id, meta]) =>
      meta && visiblePlayerIds.has(id) ? [[id, meta] as const] : [],
    )
    .toSorted(
      ([firstId, first], [secondId, second]) =>
        second.totalGiven +
          second.totalScored -
          (first.totalGiven + first.totalScored) ||
        first.name.localeCompare(second.name, 'nl-BE') ||
        firstId.localeCompare(secondId),
    );
  const nodeOrbitRadius = Math.max(
    NODE_ORBIT_RADIUS,
    (rankedPlayers.length * NODE_MIN_CENTER_DISTANCE) / (Math.PI * HALF),
  );
  const svgSize = Math.max(
    SVG_SIZE,
    Math.ceil(nodeOrbitRadius * HALF + NODE_RADIUS * HALF + SVG_NODE_MARGIN),
  );
  const svgCenter = svgSize / HALF;
  const nodes: NetworkNode[] = rankedPlayers.map(([id, meta], index) => {
    const angle =
      -Math.PI / HALF +
      (index / Math.max(rankedPlayers.length, 1)) * Math.PI * HALF;
    return {
      id,
      name: meta.name,
      shortName: getShortName(meta.name),
      photo: meta.photo,
      totalGiven: meta.totalGiven,
      totalScored: meta.totalScored,
      cx: svgCenter + Math.cos(angle) * nodeOrbitRadius,
      cy: svgCenter + Math.sin(angle) * nodeOrbitRadius,
    };
  });
  const nodeById = new Map(nodes.map((node) => [node.id, node]));
  const maxCount = Math.max(
    ...selectedPairs.map((pair) => pair.count),
    EMPTY_MAX_VALUE,
  );
  const edges: NetworkEdge[] = selectedPairs.flatMap((pair, edgeIndex) => {
    const from = nodeById.get(pair.passerId);
    const to = nodeById.get(pair.scorerId);
    if (!from || !to) {
      return [];
    }
    const ratio = pair.count / maxCount;
    return [
      {
        key: `${pair.passerId}->${pair.scorerId}`,
        from,
        to,
        count: pair.count,
        path: buildCurvedEdgePath(from, to, edgeIndex),
        strokeWidth:
          MIN_STROKE_WIDTH + ratio * (MAX_STROKE_WIDTH - MIN_STROKE_WIDTH),
      },
    ];
  });
  return { nodes, edges, svgSize };
}

function buildReciprocalDuos(
  pairs: readonly PublicAssistPairRow[],
): ReciprocalDuo[] {
  const duos = pairs.reduce<Record<string, ReciprocalDuo>>(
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
  return Object.values(duos).toSorted(
    (first, second) =>
      second.total - first.total ||
      first.firstName.localeCompare(second.firstName, 'nl-BE') ||
      first.secondName.localeCompare(second.secondName, 'nl-BE'),
  );
}

function AssistNetwork({
  pairs,
  activeTarget,
  setActiveTarget,
}: {
  pairs: readonly PublicAssistPairRow[];
  activeTarget: ActiveNetworkTarget;
  setActiveTarget: (target: ActiveNetworkTarget) => void;
}) {
  const reactId = useId();
  const markerId = `assist-network-arrow-${reactId.replaceAll(':', '')}`;
  const avatarId = (index: number) => `${markerId}-avatar-${index}`;
  const { nodes, edges, svgSize } = buildNetworkModel(pairs);
  const minCount = Math.min(...edges.map((edge) => edge.count));
  const maxCount = Math.max(...edges.map((edge) => edge.count));
  const visibleCount = Math.min(INITIAL_NETWORK_EDGES, pairs.length);

  return (
    <GoldgettersStack gap="sm">
      <h3 className="font-display text-lg font-semibold text-brand-ink">
        Assistnetwerk · top {visibleCount}
      </h3>
      <svg
        viewBox={`0 0 ${svgSize} ${svgSize}`}
        className="h-auto w-full max-w-none overflow-visible"
        role="group"
        aria-label={`Top ${visibleCount} assistrelaties, van aangever naar doelpuntenmaker`}
      >
        <defs>
          <marker
            id={markerId}
            viewBox="0 0 10 10"
            refX="8"
            refY="5"
            markerWidth="4"
            markerHeight="4"
            markerUnits="userSpaceOnUse"
            orient="auto"
          >
            <path d="M 0 1 L 10 5 L 0 9 z" className="fill-brand-accent" />
          </marker>
          {nodes.map((node, index) => (
            <clipPath key={node.id} id={avatarId(index)}>
              <circle cx={node.cx} cy={node.cy} r={NODE_RADIUS} />
            </clipPath>
          ))}
        </defs>
        {edges.map((edge) => {
          const label = `${edge.from.name} assisteert ${edge.to.name}: ${edge.count} ${edge.count === 1 ? 'assist' : 'assists'}`;
          const opacity = getEdgeOpacity(edge, activeTarget);
          return (
            <path
              key={edge.key}
              d={edge.path}
              fill="none"
              strokeWidth={edge.strokeWidth}
              markerEnd={`url(#${markerId})`}
              opacity={opacity}
              className="stroke-brand-accent focus-visible:outline-2 focus-visible:outline-primary"
              role="img"
              aria-label={label}
              tabIndex={0}
              onPointerEnter={() =>
                setActiveTarget({ kind: 'pair', key: edge.key })
              }
              onPointerLeave={() => setActiveTarget(null)}
              onFocus={() => setActiveTarget({ kind: 'pair', key: edge.key })}
              onBlur={() => setActiveTarget(null)}
            >
              <title>{label}</title>
            </path>
          );
        })}
        {nodes.map((node, index) => (
          <Link
            key={node.id}
            href={`/team/${node.id}`}
            aria-label={`${node.name}; ${node.totalGiven} assists gegeven; ${node.totalScored} assists ontvangen`}
            title={`${node.name}: ${node.totalGiven} assists gegeven, ${node.totalScored} assists ontvangen`}
            className="outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            onPointerEnter={() =>
              setActiveTarget({ kind: 'player', id: node.id })
            }
            onPointerLeave={() => setActiveTarget(null)}
            onFocus={() => setActiveTarget({ kind: 'player', id: node.id })}
            onBlur={() => setActiveTarget(null)}
          >
            {node.photo ? (
              <image
                href={node.photo.src}
                x={node.cx - NODE_RADIUS}
                y={node.cy - NODE_RADIUS}
                width={NODE_RADIUS * HALF}
                height={NODE_RADIUS * HALF}
                preserveAspectRatio="xMidYMid slice"
                clipPath={`url(#${avatarId(index)})`}
              />
            ) : (
              <circle
                cx={node.cx}
                cy={node.cy}
                r={NODE_RADIUS}
                className="fill-brand-surface-warm"
              />
            )}
            <circle
              cx={node.cx}
              cy={node.cy}
              r={NODE_RADIUS}
              fill="none"
              strokeWidth={MIN_STROKE_WIDTH}
              className="stroke-brand-accent"
            />
            {!node.photo ? (
              <text
                x={node.cx}
                y={node.cy}
                textAnchor="middle"
                dominantBaseline="central"
                className="fill-brand-ink font-mono text-[8px] font-semibold"
              >
                {node.shortName}
              </text>
            ) : null}
          </Link>
        ))}
      </svg>
      <BodyText size="detail" tone="muted">
        Alleen de {visibleCount} sterkste gerichte assistrelaties staan in dit
        netwerk. Focus of hover een pijl voor aangever, doelpuntenmaker en exact
        aantal; pijldikte geeft het aantal aan.
      </BodyText>
      <BodyText size="compact" tone="muted">
        Dun: {minCount} {minCount === 1 ? 'assist' : 'assists'} · dik:{' '}
        {maxCount} {maxCount === 1 ? 'assist' : 'assists'}
      </BodyText>
    </GoldgettersStack>
  );
}

const HEAT_CLASSES = [
  'bg-brand-surface/25 text-brand-ink/40',
  'bg-brand-accent/10',
  'bg-brand-accent/20',
  'bg-brand-accent/35',
  'bg-brand-accent/50',
  'bg-brand-accent/70 text-brand-surface',
] as const;

type MatrixPlayer = {
  name: string;
  photo: { src: string; alt: string } | null;
};

function AssistMatrix({
  pairs,
  setActiveTarget,
}: {
  pairs: readonly PublicAssistPairRow[];
  setActiveTarget: (target: ActiveNetworkTarget) => void;
}) {
  const playersById = pairs.reduce<Record<string, MatrixPlayer | undefined>>(
    (current, pair) => {
      const passer = current[pair.passerId];
      const scorer = current[pair.scorerId];
      return {
        ...current,
        [pair.passerId]: {
          name: pair.passerName,
          photo: pair.passerPhoto ?? passer?.photo ?? null,
        },
        [pair.scorerId]: {
          name: pair.scorerName,
          photo: pair.scorerPhoto ?? scorer?.photo ?? null,
        },
      };
    },
    {},
  );
  const players = Object.entries(playersById)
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
        Aangever staat op de rij; doelpuntenmaker staat op de kolom. Elke cel
        toont het exacte aantal.
      </BodyText>
      <div className="w-full max-w-full overflow-hidden rounded-md border border-brand-border">
        <table
          className="w-full table-fixed border-separate border-spacing-0 text-xs"
          aria-label="Assistmatrix: aangever per doelpuntenmaker"
        >
          <colgroup>
            <col className="w-28 sm:w-36" />
            {players.map(([id]) => (
              <col key={id} />
            ))}
          </colgroup>
          <thead>
            <tr>
              <th
                scope="col"
                className="sticky left-0 z-20 w-16 border-b border-r border-brand-border bg-brand-surface p-1 text-left sm:w-40 sm:p-2"
              >
                Aangever ↓
              </th>
              {players.map(([id, player]) => (
                <th
                  key={id}
                  scope="col"
                  className="h-24 border-b border-brand-border bg-brand-surface p-0.5 text-center align-bottom sm:h-32 sm:p-1"
                >
                  <Link
                    href={`/team/${id}`}
                    title={player.name}
                    aria-label={`Speler ${player.name}`}
                    className="mx-auto flex h-full w-full flex-col items-center justify-end gap-1 rounded-md text-brand-ink hover:text-brand-accent focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-primary"
                  >
                    {player.photo ? (
                      <Image
                        src={player.photo.src}
                        alt={player.photo.alt}
                        width={20}
                        height={20}
                        unoptimized
                        className="size-2.5 shrink-0 rounded-full object-cover sm:size-5"
                      />
                    ) : (
                      <span
                        aria-hidden="true"
                        className="flex size-2.5 shrink-0 items-center justify-center rounded-full bg-brand-surface-warm text-[6px] font-semibold sm:size-5 sm:text-[9px]"
                      >
                        {player.name.slice(0, 1)}
                      </span>
                    )}
                    <span className="[writing-mode:vertical-rl] rotate-180 text-[8px] leading-none sm:text-[10px]">
                      {player.name}
                    </span>
                  </Link>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {players.map(([passerId, passer]) => (
              <tr key={passerId}>
                <th
                  scope="row"
                  className="sticky left-0 z-10 border-b border-r border-brand-border bg-brand-surface p-1 text-left sm:p-1.5"
                >
                  <Link
                    href={`/team/${passerId}`}
                    title={passer.name}
                    aria-label={`Speler ${passer.name}`}
                    className="flex min-w-0 items-center gap-1.5 rounded-md text-brand-ink hover:text-brand-accent hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                  >
                    {passer.photo ? (
                      <Image
                        src={passer.photo.src}
                        alt={passer.photo.alt}
                        width={20}
                        height={20}
                        unoptimized
                        className="size-2.5 shrink-0 rounded-full object-cover sm:size-5"
                      />
                    ) : (
                      <span
                        aria-hidden="true"
                        className="flex size-2.5 shrink-0 items-center justify-center rounded-full bg-brand-surface-warm text-[6px] font-semibold sm:size-5 sm:text-[9px]"
                      >
                        {passer.name.slice(0, 1)}
                      </span>
                    )}
                    <span className="min-w-0 truncate text-[9px] sm:text-xs">
                      {getShortName(passer.name)}
                    </span>
                  </Link>
                </th>
                {players.map(([scorerId, scorer]) => {
                  const count = counts.get(`${passerId}->${scorerId}`) ?? 0;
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
                      aria-label={`${passer.name} naar ${scorer.name}: ${count} ${count === 1 ? 'assist' : 'assists'}`}
                      tabIndex={0}
                      className={`border-b border-brand-border px-0 py-2 text-center font-mono text-[9px] tabular-nums focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-primary sm:text-xs ${HEAT_CLASSES[intensity]}`}
                      onPointerEnter={() =>
                        setActiveTarget({
                          kind: 'pair',
                          key: `${passerId}->${scorerId}`,
                        })
                      }
                      onPointerLeave={() => setActiveTarget(null)}
                      onFocus={() =>
                        setActiveTarget({
                          kind: 'pair',
                          key: `${passerId}->${scorerId}`,
                        })
                      }
                      onBlur={() => setActiveTarget(null)}
                    >
                      {count}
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

function ReciprocalDuoList({
  pairs,
}: {
  pairs: readonly PublicAssistPairRow[];
}) {
  const duos = buildReciprocalDuos(pairs);
  return (
    <GoldgettersStack gap="sm">
      <h3 className="font-display text-lg font-semibold text-brand-ink">
        Duo&apos;s samengeteld
      </h3>
      <BodyText size="detail" tone="muted">
        Beide richtingen bij elkaar opgeteld; de uitsplitsing blijft zichtbaar.
      </BodyText>
      <ol
        aria-label="Duo's met samengetelde assists"
        className="divide-y divide-brand-border/70 border-y border-brand-border"
      >
        {duos.map((duo) => (
          <li
            key={duo.key}
            className="flex items-center justify-between gap-3 py-3"
          >
            <div className="flex min-w-0 flex-1 items-center gap-2 sm:gap-3">
              <div className="flex min-w-0 items-center gap-1 sm:gap-2">
                <Link
                  href={`/team/${duo.firstId}`}
                  aria-label={`Speler ${duo.firstName}`}
                  className="flex min-w-0 items-center gap-1 rounded-md text-sm font-medium text-brand-ink hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                >
                  {duo.firstPhoto ? (
                    <Image
                      src={duo.firstPhoto.src}
                      alt={duo.firstPhoto.alt}
                      width={28}
                      height={28}
                      unoptimized
                      className="size-7 shrink-0 rounded-full object-cover"
                    />
                  ) : (
                    <span
                      aria-hidden="true"
                      className="flex size-7 shrink-0 items-center justify-center rounded-full bg-brand-surface-warm text-xs font-semibold"
                    >
                      {duo.firstName.slice(0, 1)}
                    </span>
                  )}
                  <span className="min-w-0 truncate">{duo.firstName}</span>
                </Link>
                <span aria-hidden="true" className="shrink-0 text-brand-ink/50">
                  ↔
                </span>
                <Link
                  href={`/team/${duo.secondId}`}
                  aria-label={`Speler ${duo.secondName}`}
                  className="flex min-w-0 items-center gap-1 rounded-md text-sm font-medium text-brand-ink hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                >
                  {duo.secondPhoto ? (
                    <Image
                      src={duo.secondPhoto.src}
                      alt={duo.secondPhoto.alt}
                      width={28}
                      height={28}
                      unoptimized
                      className="size-7 shrink-0 rounded-full object-cover"
                    />
                  ) : (
                    <span
                      aria-hidden="true"
                      className="flex size-7 shrink-0 items-center justify-center rounded-full bg-brand-surface-warm text-xs font-semibold"
                    >
                      {duo.secondName.slice(0, 1)}
                    </span>
                  )}
                  <span className="min-w-0 truncate">{duo.secondName}</span>
                </Link>
              </div>
              <span className="hidden text-xs text-brand-ink/60 sm:inline">
                {duo.firstToSecond} → {duo.secondToFirst} per richting
              </span>
            </div>
            <div className="flex shrink-0 flex-col items-end">
              <MonoText className="font-display text-lg font-semibold text-brand-ink">
                {duo.total}
              </MonoText>
              <span className="text-[10px] text-brand-ink/60 sm:hidden">
                {duo.firstToSecond} → {duo.secondToFirst}
              </span>
            </div>
          </li>
        ))}
      </ol>
    </GoldgettersStack>
  );
}

export function AssistNetworkDisplay({
  pairs,
  emptyMessage,
}: {
  pairs: readonly PublicAssistPairRow[];
  players: readonly { id: string; name: string }[];
  emptyMessage: string;
}) {
  const [activeTarget, setActiveTarget] = useState<ActiveNetworkTarget>(null);
  if (pairs.length === 0) {
    return (
      <BodyText size="base" tone="muted">
        {emptyMessage}
      </BodyText>
    );
  }
  return (
    <GoldgettersStack gap="xl">
      <AssistNetwork
        pairs={pairs}
        activeTarget={activeTarget}
        setActiveTarget={setActiveTarget}
      />
      <AssistMatrix pairs={pairs} setActiveTarget={setActiveTarget} />
      <ReciprocalDuoList pairs={pairs} />
    </GoldgettersStack>
  );
}
