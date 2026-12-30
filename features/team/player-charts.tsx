'use client';

import {
  Bar,
  BarChart,
  CartesianGrid,
  LabelList,
  ReferenceLine,
  XAxis,
  YAxis,
} from 'recharts';
import {
  BreakdownDonutChart,
  type BreakdownDonutItem,
} from '@/components/goldgetters/design/charts';
import { BodyText } from '@/components/goldgetters/design/typography';
import {
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from '@/components/ui/chart';
import type {
  PlayerAssistPartnerRow,
  PlayerGoalTimingBucket,
  PlayerSeasonRow,
} from './player-stats';

export type SeasonChartMode = 'total' | 'perMatch' | 'teamShare';
export type AssistChartMode = 'count' | 'percent';

export const MIN_ASSIST_CHEMISTRY_TOTAL = 3;

const GOALS_COLOR = '#D4AF37';
const ASSISTS_COLOR = '#64748B';

const ratioChartConfig = {
  goals: {
    label: 'Doelpunten',
    color: GOALS_COLOR,
  },
  assists: {
    label: 'Assists',
    color: ASSISTS_COLOR,
  },
} satisfies ChartConfig;

export function PlayerRatioDonut({
  goals,
  assists,
}: {
  goals: number;
  assists: number;
}) {
  const total = goals + assists;
  const goalsPct = total > 0 ? Math.round((goals / total) * 100) : 0;
  const assistsPct = total > 0 ? 100 - goalsPct : 0;

  const items: BreakdownDonutItem[] = [
    {
      key: 'goals',
      label: 'Doelpunten',
      value: goals,
      percentage: goalsPct,
      color: GOALS_COLOR,
      dotClass: 'bg-[#D4AF37]',
    },
    {
      key: 'assists',
      label: 'Assists',
      value: assists,
      percentage: assistsPct,
      color: ASSISTS_COLOR,
      dotClass: 'bg-[#64748B]',
    },
  ];

  return (
    <BreakdownDonutChart
      title="Bijdragen"
      subtitle={`${total} doelpunten + assists`}
      centerValue={total}
      ariaLabel={`Doelpunten en assists verhouding: ${goals} doelpunten, ${assists} assists`}
      config={ratioChartConfig}
      items={items}
    />
  );
}

const seasonTrendConfig = {
  goals: {
    label: 'Doelpunten',
    color: GOALS_COLOR,
  },
  assists: {
    label: 'Assists',
    color: ASSISTS_COLOR,
  },
} satisfies ChartConfig;

const seasonPerMatchConfig = {
  goalsPerMatch: {
    label: 'D/W',
    color: GOALS_COLOR,
  },
  assistsPerMatch: {
    label: 'A/W',
    color: ASSISTS_COLOR,
  },
} satisfies ChartConfig;

const seasonTeamShareConfig = {
  teamGoalSharePct: {
    label: '% teamgoals (D)',
    color: GOALS_COLOR,
  },
  teamAssistSharePct: {
    label: '% teamgoals (A)',
    color: ASSISTS_COLOR,
  },
} satisfies ChartConfig;

function formatPercentTick(value: number): string {
  return `${Math.abs(value)}%`;
}

function formatDecimalTick(value: number): string {
  return value.toFixed(1).replace('.', ',');
}

function getSeasonChartAriaLabel(mode: SeasonChartMode): string {
  if (mode === 'perMatch') {
    return 'Gemiddeld aantal doelpunten en assists per wedstrijd per seizoen';
  }
  if (mode === 'teamShare') {
    return 'Aandeel van speler in teamgoals per seizoen';
  }
  return 'Doelpunten en assists per seizoen';
}

export function PlayerSeasonTrendChart({
  seasons,
  mode = 'total',
}: {
  seasons: readonly PlayerSeasonRow[];
  mode?: SeasonChartMode;
}) {
  const chronological = [...seasons].reverse().map((row) => ({
    seasonName: row.seasonName,
    goals: row.goals,
    assists: row.assists,
    goalsPerMatch: row.goalsPerMatch,
    assistsPerMatch: row.assistsPerMatch,
    teamGoalSharePct: row.teamGoalSharePct ?? 0,
    teamAssistSharePct: row.teamAssistSharePct ?? 0,
    teamGoalsPlayed: row.teamGoalsPlayed,
  }));

  if (chronological.length === 0) {
    return null;
  }

  if (mode === 'teamShare') {
    return (
      <ChartContainer
        config={seasonTeamShareConfig}
        className="aspect-auto h-56 w-full"
        aria-label={getSeasonChartAriaLabel(mode)}
      >
        <BarChart data={chronological} accessibilityLayer>
          <CartesianGrid vertical={false} />
          <XAxis
            dataKey="seasonName"
            tickLine={false}
            tickMargin={8}
            axisLine={false}
          />
          <YAxis
            domain={[
              0,
              (dataMax: number) => Math.max(20, Math.ceil(dataMax / 10) * 10),
            ]}
            tickFormatter={formatPercentTick}
            tickLine={false}
            axisLine={false}
          />
          <ChartTooltip
            content={
              <ChartTooltipContent
                formatter={(value, name, item) => {
                  const payload = item.payload as
                    | {
                        goals?: number;
                        assists?: number;
                        teamGoalsPlayed?: number;
                      }
                    | undefined;
                  const isAssist = name === 'teamAssistSharePct';
                  const count = isAssist
                    ? (payload?.assists ?? 0)
                    : (payload?.goals ?? 0);
                  const teamGoals = payload?.teamGoalsPlayed ?? 0;
                  const label = isAssist ? 'Assists' : 'Doelpunten';
                  return (
                    <span className="font-mono tabular-nums">
                      {label}: {Number(value)}% ({count} van {teamGoals}{' '}
                      teamgoals)
                    </span>
                  );
                }}
              />
            }
          />
          <ChartLegend content={<ChartLegendContent />} />
          <Bar
            dataKey="teamGoalSharePct"
            fill={seasonTeamShareConfig.teamGoalSharePct.color}
            radius={[4, 4, 0, 0]}
            isAnimationActive={false}
          />
          <Bar
            dataKey="teamAssistSharePct"
            fill={seasonTeamShareConfig.teamAssistSharePct.color}
            radius={[4, 4, 0, 0]}
            isAnimationActive={false}
          />
        </BarChart>
      </ChartContainer>
    );
  }

  if (mode === 'perMatch') {
    return (
      <ChartContainer
        config={seasonPerMatchConfig}
        className="aspect-auto h-56 w-full"
        aria-label={getSeasonChartAriaLabel(mode)}
      >
        <BarChart data={chronological} accessibilityLayer>
          <CartesianGrid vertical={false} />
          <XAxis
            dataKey="seasonName"
            tickLine={false}
            tickMargin={8}
            axisLine={false}
          />
          <YAxis
            allowDecimals
            tickFormatter={formatDecimalTick}
            tickLine={false}
            axisLine={false}
          />
          <ChartTooltip
            content={
              <ChartTooltipContent
                formatter={(value, name) => {
                  const label = name === 'goalsPerMatch' ? 'D/W' : 'A/W';
                  return (
                    <span className="font-mono tabular-nums">
                      {label}: {Number(value).toFixed(1).replace('.', ',')}
                    </span>
                  );
                }}
              />
            }
          />
          <ChartLegend content={<ChartLegendContent />} />
          <Bar
            dataKey="goalsPerMatch"
            fill={seasonPerMatchConfig.goalsPerMatch.color}
            radius={[4, 4, 0, 0]}
            isAnimationActive={false}
          />
          <Bar
            dataKey="assistsPerMatch"
            fill={seasonPerMatchConfig.assistsPerMatch.color}
            radius={[4, 4, 0, 0]}
            isAnimationActive={false}
          />
        </BarChart>
      </ChartContainer>
    );
  }

  return (
    <ChartContainer
      config={seasonTrendConfig}
      className="aspect-auto h-56 w-full"
      aria-label={getSeasonChartAriaLabel(mode)}
    >
      <BarChart data={chronological} accessibilityLayer>
        <CartesianGrid vertical={false} />
        <XAxis
          dataKey="seasonName"
          tickLine={false}
          tickMargin={8}
          axisLine={false}
        />
        <YAxis allowDecimals={false} tickLine={false} axisLine={false} />
        <ChartTooltip content={<ChartTooltipContent />} />
        <ChartLegend content={<ChartLegendContent />} />
        <Bar
          dataKey="goals"
          fill={seasonTrendConfig.goals.color}
          radius={[4, 4, 0, 0]}
          isAnimationActive={false}
        />
        <Bar
          dataKey="assists"
          fill={seasonTrendConfig.assists.color}
          radius={[4, 4, 0, 0]}
          isAnimationActive={false}
        />
      </BarChart>
    </ChartContainer>
  );
}

const butterflyConfig = {
  assistedByNeg: {
    label: 'Assist van',
    color: ASSISTS_COLOR,
  },
  assistsGiven: {
    label: 'Assist aan',
    color: GOALS_COLOR,
  },
} satisfies ChartConfig;

function buildSymmetricAxis(rawMax: number): { max: number; ticks: number[] } {
  const safeMax = Math.max(1, rawMax);
  const candidates = [1, 2, 5, 10, 15, 20, 25, 30, 40, 50, 75, 100];
  const step =
    candidates.find((candidate) => candidate * 3 >= safeMax) ??
    Math.ceil(safeMax / 3 / 10) * 10;
  const halfTickCount = Math.ceil(safeMax / step);
  const max = halfTickCount * step;
  const ticks = Array.from(
    { length: halfTickCount * 2 + 1 },
    (_, index) => -max + index * step,
  );
  return { max, ticks };
}

function formatButterflyTick(value: number, mode: AssistChartMode): string {
  const abs = Math.abs(value);
  return mode === 'percent' ? `${abs}%` : String(abs);
}

function formatButterflyLabel(value: unknown, mode: AssistChartMode): string {
  const abs = Math.abs(Number(value ?? 0));
  if (abs === 0) {
    return '';
  }
  return mode === 'percent' ? `${abs}%` : String(abs);
}

type ButterflyLabelProps = {
  x?: number | string;
  y?: number | string;
  width?: number | string;
  height?: number | string;
  value?: unknown;
};

function renderOutsideButterflyLabel(
  props: ButterflyLabelProps,
  side: 'left' | 'right',
  mode: AssistChartMode,
) {
  const label = formatButterflyLabel(props.value, mode);
  if (!label) {
    return null;
  }
  const posX = Number(props.x ?? 0);
  const posY = Number(props.y ?? 0);
  const width = Number(props.width ?? 0);
  const height = Number(props.height ?? 0);
  const anchorX =
    side === 'left'
      ? Math.min(posX, posX + width) - 6
      : Math.max(posX, posX + width) + 6;
  const centerY = posY + height / 2;

  return (
    <text
      x={anchorX}
      y={centerY}
      dy="0.35em"
      textAnchor={side === 'left' ? 'end' : 'start'}
      className="fill-foreground font-mono text-xs tabular-nums"
    >
      {label}
    </text>
  );
}

type ButterflyDatum = {
  partnerName: string;
  assistedByNeg: number;
  assistsGiven: number;
  assistedBy: number;
  assistsGivenCount: number;
  playerReceivedTotal: number;
  partnerReceivedTotal: number;
  assistedByPct: number;
  assistsGivenPct: number;
};

export function PlayerAssistButterflyChart({
  partners,
  mode = 'count',
}: {
  partners: readonly PlayerAssistPartnerRow[];
  mode?: AssistChartMode;
}) {
  const filteredPartners =
    mode === 'percent'
      ? partners
          .filter((partner) => partner.total >= MIN_ASSIST_CHEMISTRY_TOTAL)
          .toSorted(
            (first, second) =>
              Math.max(second.assistedByPct, second.assistsGivenPct) -
                Math.max(first.assistedByPct, first.assistsGivenPct) ||
              second.total - first.total,
          )
      : partners;

  const chartData: ButterflyDatum[] = filteredPartners
    .slice(0, 7)
    .map((partner) => ({
      partnerName: partner.partnerName,
      assistedByNeg:
        mode === 'percent' ? -partner.assistedByPct : -partner.assistedBy,
      assistsGiven:
        mode === 'percent' ? partner.assistsGivenPct : partner.assistsGiven,
      assistedBy: partner.assistedBy,
      assistsGivenCount: partner.assistsGiven,
      playerReceivedTotal: partner.playerReceivedTotal,
      partnerReceivedTotal: partner.partnerReceivedTotal,
      assistedByPct: partner.assistedByPct,
      assistsGivenPct: partner.assistsGivenPct,
    }));

  if (chartData.length === 0) {
    if (mode === 'percent') {
      return (
        <BodyText size="detail" tone="muted">
          Geen assistpartners met minstens {MIN_ASSIST_CHEMISTRY_TOTAL} assists
          in deze categorie.
        </BodyText>
      );
    }
    return null;
  }

  const rawMax = Math.max(
    1,
    ...chartData.flatMap((row) => [
      Math.abs(row.assistedByNeg),
      Math.abs(row.assistsGiven),
    ]),
  );
  const { max: axisMax, ticks } = buildSymmetricAxis(rawMax);

  return (
    <ChartContainer
      config={butterflyConfig}
      className="aspect-auto h-64 w-full"
      aria-label={
        mode === 'percent'
          ? `Top assistpartners in procenten (min. ${MIN_ASSIST_CHEMISTRY_TOTAL} assists): links aandeel van mijn assists via partner, rechts aandeel van partners assists via mij`
          : 'Top assistpartners: links assist van, rechts assist aan'
      }
    >
      <BarChart
        data={chartData}
        layout="vertical"
        stackOffset="sign"
        margin={{ top: 8, right: 48, bottom: 8, left: 48 }}
        accessibilityLayer
      >
        <CartesianGrid horizontal={false} />
        <XAxis
          type="number"
          domain={[-axisMax, axisMax]}
          ticks={ticks}
          allowDecimals={false}
          tickFormatter={(value) => formatButterflyTick(Number(value), mode)}
          tick={{ className: 'font-mono tabular-nums' }}
          tickLine={false}
          axisLine={false}
        />
        <YAxis
          type="category"
          dataKey="partnerName"
          width={110}
          tickLine={false}
          axisLine={false}
        />
        <ReferenceLine x={0} stroke="var(--border)" />
        <ChartTooltip
          content={
            <ChartTooltipContent
              formatter={(_value, name, item) => {
                const payload = item.payload as ButterflyDatum | undefined;
                if (!payload) {
                  return null;
                }
                if (name === 'assistedByNeg') {
                  return (
                    <span className="font-mono tabular-nums">
                      Assist van: {payload.assistedByPct}% ({payload.assistedBy}
                      /{payload.playerReceivedTotal} assists)
                    </span>
                  );
                }
                return (
                  <span className="font-mono tabular-nums">
                    Assist aan: {payload.assistsGivenPct}% (
                    {payload.assistsGivenCount}/{payload.partnerReceivedTotal}{' '}
                    assists)
                  </span>
                );
              }}
            />
          }
        />
        <ChartLegend content={<ChartLegendContent />} />
        <Bar
          dataKey="assistedByNeg"
          stackId="assists"
          fill={butterflyConfig.assistedByNeg.color}
          radius={[4, 0, 0, 4]}
          isAnimationActive={false}
        >
          <LabelList
            dataKey="assistedByNeg"
            content={(props) =>
              renderOutsideButterflyLabel(props, 'left', mode)
            }
          />
        </Bar>
        <Bar
          dataKey="assistsGiven"
          stackId="assists"
          fill={butterflyConfig.assistsGiven.color}
          radius={[0, 4, 4, 0]}
          isAnimationActive={false}
        >
          <LabelList
            dataKey="assistsGiven"
            content={(props) =>
              renderOutsideButterflyLabel(props, 'right', mode)
            }
          />
        </Bar>
      </BarChart>
    </ChartContainer>
  );
}

const goalTimingConfig = {
  goals: {
    label: 'Doelpunten',
    color: GOALS_COLOR,
  },
} satisfies ChartConfig;

export function PlayerGoalTimingChart({
  buckets,
  sampleSize,
}: {
  buckets: readonly PlayerGoalTimingBucket[];
  sampleSize: number;
}) {
  const hasGoals = buckets.some((bucket) => bucket.goals > 0);
  if (!hasGoals) {
    return null;
  }

  return (
    <ChartContainer
      config={goalTimingConfig}
      className="aspect-auto h-56 w-full"
      aria-label={`Tijdstip van doelpunten per 5 minuten, inclusief 55+ overflow; ${sampleSize} doelpunten in totaal`}
    >
      <BarChart data={[...buckets]} accessibilityLayer>
        <CartesianGrid vertical={false} />
        <XAxis
          dataKey="label"
          tickLine={false}
          tickMargin={8}
          axisLine={false}
        />
        <YAxis allowDecimals={false} tickLine={false} axisLine={false} />
        <ChartTooltip content={<ChartTooltipContent />} />
        <Bar
          dataKey="goals"
          fill={goalTimingConfig.goals.color}
          radius={[4, 4, 0, 0]}
          isAnimationActive={false}
        />
      </BarChart>
    </ChartContainer>
  );
}
