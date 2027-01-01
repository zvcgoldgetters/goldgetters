'use client';

import { useId, useState } from 'react';
import Link from 'next/link';
import { BodyText, MonoText } from '@/components/goldgetters/design/typography';
import { GoldgettersGrid } from '@/components/goldgetters/layout/grid';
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
const MIN_FLOW_WIDTH = 2;
const MAX_FLOW_WIDTH = 14;
const EMPTY_MAX_VALUE = 1;
const SANKEY_VIEWBOX_WIDTH = 760;
const SANKEY_VIEWBOX_HEIGHT = 500;
const SANKEY_NODE_TOP = 36;
const SANKEY_NODE_SPAN = 440;
const SANKEY_NODE_BAR_HEIGHT = 14;
const SANKEY_LEFT_EDGE = 190;
const SANKEY_RIGHT_EDGE = 570;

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
  'bg-brand-surface',
  'bg-brand-accent/10',
  'bg-brand-accent/20',
  'bg-brand-accent/35',
  'bg-brand-accent/50',
  'bg-brand-accent/70 text-brand-surface',
] as const;

function AssistMatrix({
  pairs,
  setActiveTarget,
}: {
  pairs: readonly PublicAssistPairRow[];
  setActiveTarget: (target: ActiveNetworkTarget) => void;
}) {
  const playersById = pairs.reduce<Record<string, string>>(
    (current, pair) => ({
      ...current,
      [pair.passerId]: pair.passerName,
      [pair.scorerId]: pair.scorerName,
    }),
    {},
  );
  const players = Object.entries(playersById).toSorted(
    ([, first], [, second]) => first.localeCompare(second, 'nl-BE'),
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
      <div className="max-w-full overflow-auto rounded-md border border-brand-border">
        <table
          className="border-separate border-spacing-0 text-xs"
          aria-label="Assistmatrix: aangever per doelpuntenmaker"
        >
          <thead>
            <tr>
              <th
                scope="col"
                className="sticky left-0 z-20 min-w-32 border-b border-r border-brand-border bg-brand-surface p-2 text-left"
              >
                Aangever ↓ / doelpuntenmaker →
              </th>
              {players.map(([id, name]) => (
                <th
                  key={id}
                  scope="col"
                  className="min-w-16 border-b border-brand-border bg-brand-surface p-2 text-center"
                >
                  <span className="block max-w-20 truncate" title={name}>
                    {getShortName(name)}
                  </span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {players.map(([passerId, passerName]) => (
              <tr key={passerId}>
                <th
                  scope="row"
                  className="sticky left-0 z-10 min-w-32 border-b border-r border-brand-border bg-brand-surface p-2 text-left"
                >
                  <span className="block max-w-36 truncate" title={passerName}>
                    {passerName}
                  </span>
                </th>
                {players.map(([scorerId, scorerName]) => {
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
                      aria-label={`${passerName} naar ${scorerName}: ${count} ${count === 1 ? 'assist' : 'assists'}`}
                      tabIndex={0}
                      className={`border-b border-brand-border p-2 text-center font-mono focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-primary ${HEAT_CLASSES[intensity]}`}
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

type SankeyNode = {
  id: string;
  name: string;
  positionY: number;
  total: number;
};

function AssistSankey({ pairs }: { pairs: readonly PublicAssistPairRow[] }) {
  const [passers, scorers] = pairs.reduce<
    [Record<string, SankeyNode>, Record<string, SankeyNode>]
  >(
    ([currentPassers, currentScorers], pair) => {
      const currentPasser = currentPassers[pair.passerId] ?? {
        id: pair.passerId,
        name: pair.passerName,
        positionY: 0,
        total: 0,
      };
      const currentScorer = currentScorers[pair.scorerId] ?? {
        id: pair.scorerId,
        name: pair.scorerName,
        positionY: 0,
        total: 0,
      };
      return [
        {
          ...currentPassers,
          [pair.passerId]: {
            ...currentPasser,
            total: currentPasser.total + pair.count,
          },
        },
        {
          ...currentScorers,
          [pair.scorerId]: {
            ...currentScorer,
            total: currentScorer.total + pair.count,
          },
        },
      ];
    },
    [{}, {}],
  );
  const sortAndPosition = (nodes: Record<string, SankeyNode>) =>
    Object.values(nodes)
      .toSorted(
        (first, second) =>
          second.total - first.total ||
          first.name.localeCompare(second.name, 'nl-BE'),
      )
      .map((node, index, list) => ({
        ...node,
        positionY:
          SANKEY_NODE_TOP +
          (index * SANKEY_NODE_SPAN) /
            Math.max(list.length - 1, EMPTY_MAX_VALUE),
      }));
  const left = sortAndPosition(passers);
  const right = sortAndPosition(scorers);
  const leftById = new Map(left.map((node) => [node.id, node]));
  const rightById = new Map(right.map((node) => [node.id, node]));
  const max = Math.max(...pairs.map((pair) => pair.count), EMPTY_MAX_VALUE);
  return (
    <GoldgettersStack gap="sm">
      <h3 className="font-display text-lg font-semibold text-brand-ink">
        Assiststromen
      </h3>
      <BodyText size="detail" tone="muted">
        Lijnbreedte toont het aantal; elke lijn is ook met toetsenbordfocus en
        naam toegankelijk.
      </BodyText>
      <svg
        viewBox={`0 0 ${SANKEY_VIEWBOX_WIDTH} ${SANKEY_VIEWBOX_HEIGHT}`}
        className="h-auto w-full"
        role="group"
        aria-label="Sankey-diagram van aangever naar doelpuntenmaker"
      >
        {pairs.toReversed().map((pair) => {
          const from = leftById.get(pair.passerId);
          const to = rightById.get(pair.scorerId);
          if (!from || !to) {
            return null;
          }
          const width =
            MIN_FLOW_WIDTH +
            (pair.count / max) * (MAX_FLOW_WIDTH - MIN_FLOW_WIDTH);
          const label = `${pair.passerName} naar ${pair.scorerName}: ${pair.count} ${pair.count === 1 ? 'assist' : 'assists'}`;
          return (
            <path
              key={`${pair.passerId}->${pair.scorerId}`}
              d={`M ${SANKEY_LEFT_EDGE} ${from.positionY} C 320 ${from.positionY}, 440 ${to.positionY}, ${SANKEY_RIGHT_EDGE} ${to.positionY}`}
              fill="none"
              strokeWidth={width}
              className="stroke-brand-accent/60 hover:stroke-brand-accent focus-visible:stroke-brand-accent"
              role="img"
              aria-label={label}
              tabIndex={0}
            >
              <title>{label}</title>
            </path>
          );
        })}
        {left.map((node) => (
          <g key={`passer-${node.id}`}>
            <rect
              x="178"
              y={node.positionY - SANKEY_NODE_BAR_HEIGHT / HALF}
              width="12"
              height={SANKEY_NODE_BAR_HEIGHT}
              rx="2"
              className="fill-brand-accent"
            />
            <text
              x="168"
              y={node.positionY}
              textAnchor="end"
              dominantBaseline="central"
              className="fill-brand-ink text-[12px]"
            >
              {getShortName(node.name)}
            </text>
          </g>
        ))}
        {right.map((node) => (
          <g key={`scorer-${node.id}`}>
            <rect
              x="570"
              y={node.positionY - SANKEY_NODE_BAR_HEIGHT / HALF}
              width="12"
              height={SANKEY_NODE_BAR_HEIGHT}
              rx="2"
              className="fill-brand-accent"
            />
            <text
              x="592"
              y={node.positionY}
              dominantBaseline="central"
              className="fill-brand-ink text-[12px]"
            >
              {getShortName(node.name)}
            </text>
          </g>
        ))}
      </svg>
      <ol
        aria-label="Assiststromen met exacte aantallen"
        className="max-h-64 overflow-auto divide-y divide-brand-border/70 border-y border-brand-border"
      >
        {pairs.map((pair) => (
          <li
            key={`${pair.passerId}-${pair.scorerId}`}
            className="flex items-center justify-between gap-3 py-1.5 text-sm"
          >
            <span>
              {pair.passerName} → {pair.scorerName}
            </span>
            <MonoText>{pair.count}</MonoText>
          </li>
        ))}
      </ol>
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
        className="grid gap-x-6 divide-y divide-brand-border/70 border-y border-brand-border sm:grid-cols-2 sm:divide-y-0"
      >
        {duos.map((duo) => (
          <li
            key={duo.key}
            className="flex items-center justify-between gap-3 py-2.5"
          >
            <div className="min-w-0">
              <div className="flex min-w-0 items-center gap-1.5">
                <Link
                  href={`/team/${duo.firstId}`}
                  className="truncate rounded-md text-sm font-medium text-brand-ink hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                >
                  {duo.firstName}
                </Link>
                <span aria-hidden="true">↔</span>
                <Link
                  href={`/team/${duo.secondId}`}
                  className="truncate rounded-md text-sm font-medium text-brand-ink hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                >
                  {duo.secondName}
                </Link>
              </div>
              <BodyText size="compact" tone="muted">
                {duo.firstToSecond} → {duo.secondToFirst} assists per richting
              </BodyText>
            </div>
            <MonoText className="shrink-0 font-semibold text-brand-ink">
              {duo.total}
            </MonoText>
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
      <GoldgettersGrid columns="networkSplit" gap="lg">
        <AssistNetwork
          pairs={pairs}
          activeTarget={activeTarget}
          setActiveTarget={setActiveTarget}
        />
        <AssistMatrix pairs={pairs} setActiveTarget={setActiveTarget} />
      </GoldgettersGrid>
      <AssistSankey pairs={pairs} />
      <ReciprocalDuoList pairs={pairs} />
    </GoldgettersStack>
  );
}
