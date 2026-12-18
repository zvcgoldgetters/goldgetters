'use client';

import {
  BreakdownDonutChart,
  MetricSummaryCard,
  StackedBarChart,
  type BreakdownDonutItem,
  type MetricSummaryItem,
  type StackedBarSeries,
} from '@/components/goldgetters/design/charts';
import type { ChartConfig } from '@/components/ui/chart';
import {
  computeGoalBalanceMetrics,
  computeOutcomePercentage,
  mapMinuteDistributionData,
  type MinuteBucketInput,
} from '@/lib/statistics-presentation';

const OUTCOME_COLORS = {
  wins: '#166534',
  losses: '#BA1A1A',
  draws: '#D4AF37',
} as const;

const outcomeChartConfig = {
  wins: {
    label: 'Winst',
    color: OUTCOME_COLORS.wins,
  },
  losses: {
    label: 'Verlies',
    color: OUTCOME_COLORS.losses,
  },
  draws: {
    label: 'Gelijkspel',
    color: OUTCOME_COLORS.draws,
  },
} satisfies ChartConfig;

export function StatisticsOutcomeBreakdown({
  wins,
  draws,
  losses,
  matchCount,
  title,
}: {
  wins: number;
  draws: number;
  losses: number;
  matchCount: number;
  title: string;
}) {
  const scoredTotal = wins + draws + losses;
  const hasOutcomes = scoredTotal > 0;
  const items: BreakdownDonutItem[] = [
    {
      key: 'wins',
      label: 'Winst',
      value: wins,
      percentage: hasOutcomes ? computeOutcomePercentage(wins, scoredTotal) : 0,
      color: OUTCOME_COLORS.wins,
      dotClass: 'bg-[#166534]',
    },
    {
      key: 'losses',
      label: 'Verlies',
      value: losses,
      percentage: hasOutcomes
        ? computeOutcomePercentage(losses, scoredTotal)
        : 0,
      color: OUTCOME_COLORS.losses,
      dotClass: 'bg-[#BA1A1A]',
    },
    {
      key: 'draws',
      label: 'Gelijkspel',
      value: draws,
      percentage: hasOutcomes
        ? computeOutcomePercentage(draws, scoredTotal)
        : 0,
      color: OUTCOME_COLORS.draws,
      dotClass: 'bg-[#D4AF37]',
    },
  ];

  return (
    <BreakdownDonutChart
      title={title}
      subtitle={`${matchCount} gespeelde wedstrijden`}
      centerValue={matchCount}
      ariaLabel={`${title}: ${wins} winst, ${draws} gelijkspel, ${losses} verlies`}
      config={outcomeChartConfig}
      items={items}
    />
  );
}

function getDiffTone(goalDiff: number): MetricSummaryItem['valueTone'] {
  if (goalDiff > 0) {
    return 'positive';
  }
  if (goalDiff < 0) {
    return 'negative';
  }
  return 'default';
}

export function StatisticsGoalBalance({
  title,
  matchCount,
  goalsFor,
  goalsAgainst,
}: {
  title: string;
  matchCount: number;
  goalsFor: number;
  goalsAgainst: number;
}) {
  const {
    goalDiff,
    formattedDiff,
    avgFor,
    avgAgainst,
    hasGoals,
    forPct,
    againstPct,
  } = computeGoalBalanceMetrics({ matchCount, goalsFor, goalsAgainst });

  const metrics: MetricSummaryItem[] = [
    {
      label: 'Voor (D+)',
      value: goalsFor,
      sublabel: `${avgFor} / wedstr.`,
    },
    {
      label: 'Tegen (D-)',
      value: goalsAgainst,
      sublabel: `${avgAgainst} / wedstr.`,
    },
    {
      label: 'Saldo',
      value: formattedDiff,
      sublabel: 'D+ min D-',
      valueTone: getDiffTone(goalDiff),
    },
  ];

  return (
    <MetricSummaryCard
      title="Doelpuntenbalans"
      subtitle={`${title} · ${matchCount} gespeelde wedstrijden`}
      metrics={metrics}
      ratioBar={{
        ariaLabel: `Doelpuntenverhouding: ${goalsFor} voor, ${goalsAgainst} tegen`,
        hasValues: hasGoals,
        leftPct: forPct,
        rightPct: againstPct,
        leftLabel: `D+ ${forPct}%`,
        rightLabel: `D- ${againstPct}%`,
        leftBarClass: 'bg-[#D4AF37]',
        rightBarClass: 'bg-[#BA1A1A]',
        leftDotClass: 'bg-[#D4AF37]',
        rightDotClass: 'bg-[#BA1A1A]',
      }}
    />
  );
}

const minuteChartConfig = {
  scoredRegular: {
    label: 'Doelpunten',
    color: '#D4AF37',
  },
  scoredOwnGoal: {
    label: 'Own goal tegenstander',
    color: '#F3D878',
  },
  concededRegular: {
    label: 'Tegendoelpunten',
    color: '#BA1A1A',
  },
  concededOwnGoal: {
    label: 'Own goal Goldgetters',
    color: '#F87171',
  },
} satisfies ChartConfig;

const BAR_CORNER_RADIUS = 4;
const BOTTOM_SEGMENT_RADIUS: [number, number, number, number] = [
  0,
  0,
  BAR_CORNER_RADIUS,
  BAR_CORNER_RADIUS,
];
const TOP_SEGMENT_RADIUS: [number, number, number, number] = [
  BAR_CORNER_RADIUS,
  BAR_CORNER_RADIUS,
  0,
  0,
];

const MINUTE_CHART_SERIES: readonly StackedBarSeries[] = [
  {
    dataKey: 'scoredRegular',
    stackId: 'scored',
    color: minuteChartConfig.scoredRegular.color,
    radius: BOTTOM_SEGMENT_RADIUS,
  },
  {
    dataKey: 'scoredOwnGoal',
    stackId: 'scored',
    color: minuteChartConfig.scoredOwnGoal.color,
    radius: TOP_SEGMENT_RADIUS,
  },
  {
    dataKey: 'concededRegular',
    stackId: 'conceded',
    color: minuteChartConfig.concededRegular.color,
    radius: BOTTOM_SEGMENT_RADIUS,
  },
  {
    dataKey: 'concededOwnGoal',
    stackId: 'conceded',
    color: minuteChartConfig.concededOwnGoal.color,
    radius: TOP_SEGMENT_RADIUS,
  },
];

export function StatisticsMinuteDistribution({
  buckets,
}: {
  buckets: readonly MinuteBucketInput[];
}) {
  const chartData = mapMinuteDistributionData(buckets);

  return (
    <StackedBarChart
      data={chartData}
      xAxisKey="label"
      config={minuteChartConfig}
      series={MINUTE_CHART_SERIES}
      ariaLabel="Doelpunten en tegendoelpunten per 10 minuten"
    />
  );
}
