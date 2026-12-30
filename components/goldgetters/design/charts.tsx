'use client';

import type { CSSProperties, ReactNode } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Pie,
  PieChart,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from '@/components/ui/chart';
import { BodyText, DisplayTitle, MonoText } from './typography';

export const GOLDGETTERS_MONO_CHART_TICK = {
  fontFamily: 'var(--font-mono)',
  fontVariant: 'tabular-nums',
} as const;

export function GoldgettersChartFrame({
  config,
  ariaLabel,
  ariaDescribedBy,
  size = 'compact',
  children,
}: {
  config: ChartConfig;
  ariaLabel: string;
  ariaDescribedBy?: string;
  size?: 'compact' | 'wide';
  children: ReactNode;
}) {
  return (
    <ChartContainer
      config={config}
      className={
        size === 'wide' ? 'aspect-auto h-64 w-full' : 'aspect-auto h-56 w-full'
      }
      role="img"
      aria-label={ariaLabel}
      aria-describedby={ariaDescribedBy}
    >
      {children}
    </ChartContainer>
  );
}

/* eslint-disable id-length -- SVG labels use Recharts' x/y callback names. */
export function OutsideBarValueLabel({
  x = 0,
  y = 0,
  width = 0,
  height = 0,
  label,
  side,
}: {
  x?: number | string;
  y?: number | string;
  width?: number | string;
  height?: number | string;
  label: string;
  side: 'left' | 'right';
}) {
  if (!label) {
    return null;
  }
  const posX = Number(x);
  const posY = Number(y);
  const barWidth = Number(width);
  const barHeight = Number(height);
  const anchorX =
    side === 'left'
      ? Math.min(posX, posX + barWidth) - 6
      : Math.max(posX, posX + barWidth) + 6;
  const centerY = posY + barHeight / 2;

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
/* eslint-enable id-length */

export type BreakdownDonutItem = {
  key: string;
  label: string;
  value: number;
  percentage: number;
  color: string;
  dotClass: string;
};

const DONUT_INNER_RADIUS = '65%';
const DONUT_OUTER_RADIUS = '90%';
const DONUT_START_ANGLE = 90;
const DONUT_END_ANGLE = -270;

export function BreakdownDonutChart({
  title,
  subtitle,
  centerValue,
  ariaLabel,
  emptyLabel = 'Geen resultaten',
  config,
  items,
}: {
  title: string;
  subtitle: string;
  centerValue: number | string;
  ariaLabel: string;
  emptyLabel?: string;
  config: ChartConfig;
  items: readonly BreakdownDonutItem[];
}) {
  const activeSlices = items.filter((item) => item.value > 0);
  const hasValues = activeSlices.length > 0;
  const visibleRows = hasValues ? activeSlices : items;
  const chartData = hasValues
    ? activeSlices.map((item) => ({
        key: item.key,
        name: item.label,
        value: item.value,
        fill: item.color,
      }))
    : [
        {
          key: 'empty',
          name: emptyLabel,
          value: 1,
          fill: 'var(--border)',
        },
      ];

  return (
    <div className="flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between lg:justify-start lg:gap-8">
      <div className="flex min-w-0 flex-1 flex-col gap-4 sm:max-w-xs">
        <div className="flex flex-col gap-1">
          <DisplayTitle asChild size="detail">
            <h3>{title}</h3>
          </DisplayTitle>
          <BodyText size="base" tone="muted">
            {subtitle}
          </BodyText>
        </div>

        <dl className="flex flex-col gap-2.5">
          {visibleRows.map((item) => (
            <div key={item.key} className="flex flex-col gap-1 text-sm">
              <div className="flex items-center justify-between gap-4">
                <dt className="flex items-center gap-2 text-brand-ink">
                  <span
                    className={`size-2 shrink-0 rounded-full ${item.dotClass}`}
                    aria-hidden="true"
                  />
                  <span>{item.label}</span>
                </dt>
                <dd className="ml-auto">
                  <MonoText className="text-sm font-medium tabular-nums text-brand-ink">
                    {item.value} ({item.percentage}%)
                  </MonoText>
                </dd>
              </div>
              <div
                className="h-1.5 w-full overflow-hidden rounded-full bg-border/50"
                aria-hidden="true"
              >
                <div
                  className={`h-full w-(--bar-width) rounded-full ${item.dotClass}`}
                  style={
                    { '--bar-width': `${item.percentage}%` } as CSSProperties
                  }
                />
              </div>
            </div>
          ))}
        </dl>
      </div>

      <div className="relative size-32 shrink-0 self-center sm:size-36">
        <ChartContainer
          config={config}
          className="aspect-square size-full"
          role="img"
          aria-label={ariaLabel}
        >
          <PieChart accessibilityLayer>
            {hasValues ? (
              <ChartTooltip content={<ChartTooltipContent hideLabel />} />
            ) : null}
            <Pie
              data={chartData}
              dataKey="value"
              nameKey="name"
              innerRadius={DONUT_INNER_RADIUS}
              outerRadius={DONUT_OUTER_RADIUS}
              startAngle={DONUT_START_ANGLE}
              endAngle={DONUT_END_ANGLE}
              stroke="none"
              isAnimationActive={false}
            />
          </PieChart>
        </ChartContainer>
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <MonoText className="text-lg font-bold tabular-nums text-brand-ink">
            {centerValue}
          </MonoText>
        </div>
      </div>
    </div>
  );
}

export type MetricSummaryItem = {
  label: string;
  value: string | number;
  sublabel: string;
  valueTone?: 'default' | 'positive' | 'negative';
};

const VALUE_TONE_CLASSES: Record<
  NonNullable<MetricSummaryItem['valueTone']>,
  string
> = {
  default: 'text-brand-ink',
  positive: 'text-[#166534]',
  negative: 'text-[#BA1A1A]',
};

export function MetricSummaryCard({
  title,
  subtitle,
  metrics,
  ratioBar,
}: {
  title: string;
  subtitle: string;
  metrics: readonly MetricSummaryItem[];
  ratioBar: {
    ariaLabel: string;
    hasValues: boolean;
    leftPct: number;
    rightPct: number;
    leftLabel: string;
    rightLabel: string;
    leftBarClass: string;
    rightBarClass: string;
    leftDotClass: string;
    rightDotClass: string;
  };
}) {
  return (
    <div className="flex h-full flex-col justify-between gap-5">
      <div className="flex flex-col gap-1">
        <DisplayTitle asChild size="detail">
          <h3>{title}</h3>
        </DisplayTitle>
        <BodyText size="base" tone="muted">
          {subtitle}
        </BodyText>
      </div>

      <dl className="grid grid-cols-3 gap-4">
        {metrics.map((metric) => {
          const toneClass = VALUE_TONE_CLASSES[metric.valueTone ?? 'default'];

          return (
            <div key={metric.label} className="flex flex-col gap-1">
              <dt className="text-xs font-medium uppercase tracking-wide text-brand-muted">
                {metric.label}
              </dt>
              <dd className="flex flex-col">
                <MonoText
                  className={`text-2xl font-bold tabular-nums ${toneClass}`}
                >
                  {metric.value}
                </MonoText>
                <MonoText className="text-xs tabular-nums text-brand-muted">
                  {metric.sublabel}
                </MonoText>
              </dd>
            </div>
          );
        })}
      </dl>

      <div className="flex flex-col gap-1.5">
        <div
          className="flex h-2.5 w-full overflow-hidden rounded-full bg-border/50"
          role="img"
          aria-label={ratioBar.ariaLabel}
        >
          {ratioBar.hasValues ? (
            <>
              <div
                className={`h-full w-(--bar-width) ${ratioBar.leftBarClass}`}
                style={
                  { '--bar-width': `${ratioBar.leftPct}%` } as CSSProperties
                }
              />
              <div
                className={`h-full w-(--bar-width) ${ratioBar.rightBarClass}`}
                style={
                  { '--bar-width': `${ratioBar.rightPct}%` } as CSSProperties
                }
              />
            </>
          ) : null}
        </div>
        <div className="flex items-center justify-between text-xs text-brand-muted">
          <span className="flex items-center gap-1.5">
            <span
              className={`size-2 rounded-full ${ratioBar.leftDotClass}`}
              aria-hidden="true"
            />
            <MonoText className="tabular-nums">{ratioBar.leftLabel}</MonoText>
          </span>
          <span className="flex items-center gap-1.5">
            <MonoText className="tabular-nums">{ratioBar.rightLabel}</MonoText>
            <span
              className={`size-2 rounded-full ${ratioBar.rightDotClass}`}
              aria-hidden="true"
            />
          </span>
        </div>
      </div>
    </div>
  );
}

export type StackedBarSeries = {
  dataKey: string;
  stackId: string;
  color: string;
  radius: [number, number, number, number];
};

export function StackedBarChart({
  data,
  xAxisKey,
  config,
  series,
  ariaLabel,
}: {
  data: Record<string, unknown>[];
  xAxisKey: string;
  config: ChartConfig;
  series: readonly StackedBarSeries[];
  ariaLabel: string;
}) {
  return (
    <ChartContainer
      config={config}
      className="aspect-auto h-56 w-full"
      aria-label={ariaLabel}
    >
      <BarChart data={data} accessibilityLayer>
        <CartesianGrid vertical={false} />
        <XAxis
          dataKey={xAxisKey}
          tickLine={false}
          tickMargin={10}
          axisLine={false}
        />
        <YAxis allowDecimals={false} tickLine={false} axisLine={false} />
        <ChartTooltip content={<ChartTooltipContent />} />
        <ChartLegend content={<ChartLegendContent />} />
        {series.map((item) => (
          <Bar
            key={item.dataKey}
            dataKey={item.dataKey}
            stackId={item.stackId}
            fill={item.color}
            radius={item.radius}
          />
        ))}
      </BarChart>
    </ChartContainer>
  );
}
