'use client';

import { useId } from 'react';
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
  GOLDGETTERS_MONO_CHART_TICK,
  GoldgettersChartFrame,
  OutsideBarValueLabel,
  BreakdownDonutChart,
  type BreakdownDonutItem,
} from '@/components/goldgetters/design/charts';
import { VisuallyHidden } from '@/components/goldgetters/design/accessibility';
import { BodyText, MonoText } from '@/components/goldgetters/design/typography';
import {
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
} from '@/lib/player-stats';
import {
  buildSymmetricAxis,
  formatButterflyLabel,
  formatButterflyTick,
  formatDecimalTick,
  formatPercentTick,
  getSeasonChartAriaLabel,
  type AssistChartMode,
  type SeasonChartMode,
} from '@/lib/player-chart-formatting';

export type {
  AssistChartMode,
  SeasonChartMode,
} from '@/lib/player-chart-formatting';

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
      <GoldgettersChartFrame
        config={seasonTeamShareConfig}
        ariaLabel={getSeasonChartAriaLabel(mode)}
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
                    <MonoText>
                      {label}: {Number(value)}% ({count} van {teamGoals}{' '}
                      teamgoals)
                    </MonoText>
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
      </GoldgettersChartFrame>
    );
  }

  if (mode === 'perMatch') {
    return (
      <GoldgettersChartFrame
        config={seasonPerMatchConfig}
        ariaLabel={getSeasonChartAriaLabel(mode)}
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
                    <MonoText>
                      {label}: {Number(value).toFixed(1).replace('.', ',')}
                    </MonoText>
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
      </GoldgettersChartFrame>
    );
  }

  return (
    <GoldgettersChartFrame
      config={seasonTrendConfig}
      ariaLabel={getSeasonChartAriaLabel(mode)}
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
    </GoldgettersChartFrame>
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
  const assistSummaryId = useId();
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
  const assistSummary = chartData
    .map(
      (partner) =>
        `${partner.partnerName}: Assist van ${partner.assistedByPct}% (${partner.assistedBy} van ${partner.playerReceivedTotal} assists); Assist aan ${partner.assistsGivenPct}% (${partner.assistsGivenCount} van ${partner.partnerReceivedTotal} assists)`,
    )
    .join('. ');

  return (
    <>
      <VisuallyHidden id={assistSummaryId}>
        Assistpartnerwaarden: {assistSummary}.
      </VisuallyHidden>
      <GoldgettersChartFrame
        config={butterflyConfig}
        size="wide"
        ariaDescribedBy={assistSummaryId}
        ariaLabel={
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
            tick={GOLDGETTERS_MONO_CHART_TICK}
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
                      <MonoText>
                        Assist van: {payload.assistedByPct}% (
                        {payload.assistedBy}/{payload.playerReceivedTotal}{' '}
                        assists)
                      </MonoText>
                    );
                  }
                  return (
                    <MonoText>
                      Assist aan: {payload.assistsGivenPct}% (
                      {payload.assistsGivenCount}/{payload.partnerReceivedTotal}{' '}
                      assists)
                    </MonoText>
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
              content={(props) => (
                <OutsideBarValueLabel
                  {...props}
                  label={formatButterflyLabel(props.value, mode)}
                  side="left"
                />
              )}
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
              content={(props) => (
                <OutsideBarValueLabel
                  {...props}
                  label={formatButterflyLabel(props.value, mode)}
                  side="right"
                />
              )}
            />
          </Bar>
        </BarChart>
      </GoldgettersChartFrame>
    </>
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
    <GoldgettersChartFrame
      config={goalTimingConfig}
      ariaLabel={`Tijdstip van doelpunten per 5 minuten, inclusief 55+ overflow; ${sampleSize} doelpunten in totaal`}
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
    </GoldgettersChartFrame>
  );
}
