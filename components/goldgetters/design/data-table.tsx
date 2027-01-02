import React from 'react';
import Link from 'next/link';
import { ArrowDown, ArrowUp, ArrowUpDown, Medal } from 'lucide-react';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableCaption,
  TableCell,
  TableHead,
  TableRow,
} from '@/components/ui/table';
import {
  clampRatio,
  formatInvertedHeatmapBg,
  formatNegativeHeatmapBg,
  formatPositiveHeatmapBg,
  type MedalRank,
  type SortDirection,
} from '@/lib/statistics-presentation';
import { cn } from '@/components/ui/utils';
import { MediaFrame } from './media-frame';
import { MonoText } from './typography';

export type { MedalRank, SortDirection };

function SortDirectionIcon({
  sortDirection,
}: {
  sortDirection: SortDirection | null;
}) {
  if (sortDirection === 'asc') {
    return <ArrowUp className="size-3 shrink-0" aria-hidden="true" />;
  }
  if (sortDirection === 'desc') {
    return <ArrowDown className="size-3 shrink-0" aria-hidden="true" />;
  }
  return <ArrowUpDown className="size-3 shrink-0" aria-hidden="true" />;
}

function SortHeaderButton({
  label,
  title,
  align = 'right',
  sortDirection,
  onSort,
}: {
  label: React.ReactNode;
  title?: string;
  align?: 'left' | 'right';
  sortDirection: SortDirection | null;
  onSort: () => void;
}) {
  return (
    <button
      type="button"
      title={title}
      aria-label={title}
      onClick={onSort}
      className={cn(
        'inline-flex items-center gap-1 text-xs font-medium tracking-[0.02em] transition-colors duration-150 ease-state-change hover:text-brand-ink motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
        align === 'right' ? 'ml-auto justify-end' : 'justify-start',
        sortDirection ? 'text-brand-ink' : 'text-brand-muted',
      )}
    >
      <span>{label}</span>
      <SortDirectionIcon sortDirection={sortDirection} />
    </button>
  );
}

function getAriaSort(
  sortDirection?: SortDirection | null,
): 'ascending' | 'descending' | 'none' | undefined {
  if (sortDirection === undefined) {
    return undefined;
  }
  if (sortDirection === 'asc') {
    return 'ascending';
  }
  if (sortDirection === 'desc') {
    return 'descending';
  }
  return 'none';
}

export function SortableNumericHead({
  children,
  title,
  sortDirection,
  onSort,
}: {
  children: React.ReactNode;
  title?: string;
  sortDirection?: SortDirection | null;
  onSort?: () => void;
}) {
  return (
    <TableHead
      title={title}
      aria-sort={getAriaSort(sortDirection)}
      className="border-r border-border/40 px-1.5 text-right text-xs font-medium tracking-[0.02em] whitespace-nowrap text-brand-muted last:border-r-0"
    >
      {onSort ? (
        <SortHeaderButton
          label={children}
          title={title}
          align="right"
          sortDirection={sortDirection ?? null}
          onSort={onSort}
        />
      ) : (
        children
      )}
    </TableHead>
  );
}

export function SortableStickyHead({
  children,
  sortDirection,
  onSort,
}: {
  children: React.ReactNode;
  sortDirection?: SortDirection | null;
  onSort?: () => void;
}) {
  return (
    <TableHead
      aria-sort={getAriaSort(sortDirection)}
      className="sticky left-0 z-10 max-w-36 truncate border-r border-border/40 bg-card px-2 text-xs font-medium tracking-[0.02em] whitespace-nowrap text-brand-muted md:static md:bg-transparent"
    >
      {onSort ? (
        <SortHeaderButton
          label={children}
          align="left"
          sortDirection={sortDirection ?? null}
          onSort={onSort}
        />
      ) : (
        children
      )}
    </TableHead>
  );
}

const TOP_VALUE_RATIO_THRESHOLD = 0.67;

type NumericCellTone =
  'performance' | 'warning' | 'danger' | 'negative' | 'inverted';
type ZeroCellTone = 'faded' | 'muted';

const MEDAL_CONFIG: Record<MedalRank, { color: string; label: string }> = {
  gold: { color: '#D4AF37', label: '1e plaats' },
  silver: { color: '#94A3B8', label: '2e plaats' },
  bronze: { color: '#CD7F32', label: '3e plaats' },
};

function getNumericCellPresentation({
  ratio,
  tone,
  isZero,
  zeroTone = 'faded',
}: {
  ratio?: number;
  tone: NumericCellTone;
  isZero: boolean;
  zeroTone?: ZeroCellTone;
}): {
  cellClass: string;
  textClass: string;
  heatmapBg?: string;
} {
  if (isZero || ratio === 0) {
    return {
      cellClass: '',
      textClass:
        zeroTone === 'muted'
          ? 'text-muted-foreground'
          : 'text-muted-foreground/30',
    };
  }

  if (tone === 'inverted' && ratio !== undefined) {
    return {
      cellClass: 'bg-(--heatmap-bg)',
      textClass:
        ratio >= TOP_VALUE_RATIO_THRESHOLD
          ? 'font-bold text-foreground'
          : 'text-foreground',
      heatmapBg: formatInvertedHeatmapBg(ratio),
    };
  }

  if (tone === 'negative') {
    if (ratio !== undefined) {
      return {
        cellClass: 'bg-(--heatmap-bg)',
        textClass:
          ratio >= TOP_VALUE_RATIO_THRESHOLD
            ? 'font-bold text-foreground'
            : 'text-foreground',
        heatmapBg: formatNegativeHeatmapBg(ratio),
      };
    }
    return {
      cellClass: 'bg-red-500/15',
      textClass: 'text-red-400',
    };
  }

  if (tone === 'warning') {
    return {
      cellClass: 'bg-amber-400/15',
      textClass: 'text-amber-300',
    };
  }

  if (tone === 'danger') {
    return {
      cellClass: 'bg-red-500/15',
      textClass: 'text-red-400',
    };
  }

  if (ratio !== undefined) {
    return {
      cellClass: 'bg-(--heatmap-bg)',
      textClass:
        ratio >= TOP_VALUE_RATIO_THRESHOLD
          ? 'font-bold text-foreground'
          : 'text-foreground',
      heatmapBg: formatPositiveHeatmapBg(ratio),
    };
  }

  return {
    cellClass: '',
    textClass: 'text-foreground',
  };
}

export function NumericHeatCell({
  children,
  ratio,
  tone = 'performance',
  isZero = false,
  zeroTone = 'faded',
  medal,
  title,
}: {
  children: React.ReactNode;
  ratio?: number;
  tone?: NumericCellTone;
  isZero?: boolean;
  zeroTone?: ZeroCellTone;
  medal?: MedalRank;
  title?: string;
}) {
  const clampedRatio = ratio !== undefined ? clampRatio(ratio) : undefined;
  const { cellClass, textClass, heatmapBg } = getNumericCellPresentation({
    ratio: clampedRatio,
    tone,
    isZero,
    zeroTone,
  });
  const medalConfig = medal !== undefined ? MEDAL_CONFIG[medal] : undefined;

  return (
    <TableCell
      title={title}
      style={
        heatmapBg !== undefined
          ? ({ '--heatmap-bg': heatmapBg } as React.CSSProperties)
          : undefined
      }
      className={cn(
        'border-r border-border/40 px-1.5 text-right whitespace-nowrap transition-colors last:border-r-0',
        cellClass,
      )}
    >
      {medalConfig !== undefined ? (
        <span className="inline-flex w-full items-center justify-end gap-1">
          <span title={medalConfig.label} className="inline-flex shrink-0">
            <Medal
              aria-label={medalConfig.label}
              color={medalConfig.color}
              className="size-3.5 shrink-0"
            />
          </span>
          <MonoText className={textClass}>{children}</MonoText>
        </span>
      ) : (
        <MonoText className={textClass}>{children}</MonoText>
      )}
    </TableCell>
  );
}

export function StickyTextHead({ children }: { children: React.ReactNode }) {
  return (
    <TableHead
      scope="col"
      className="sticky left-0 z-10 border-r border-border/40 bg-card md:static md:bg-transparent"
    >
      {children}
    </TableHead>
  );
}

export function StickyTextCell({
  children,
  title,
  expanded = false,
}: {
  children: React.ReactNode;
  title?: string;
  expanded?: boolean;
}) {
  return (
    <TableCell
      title={title}
      className={cn(
        'sticky left-0 z-10 border-r border-border/40 bg-card px-2 font-medium text-brand-ink md:static md:bg-transparent',
        expanded
          ? 'max-w-none overflow-visible whitespace-normal'
          : 'max-w-36 truncate whitespace-nowrap',
      )}
    >
      {children}
    </TableCell>
  );
}

export function DataTableSkeleton({
  label = 'Gegevens laden',
}: {
  label?: string;
} = {}) {
  return (
    <div
      role="status"
      aria-label={label}
      className="flex flex-col gap-3 rounded-xl border border-border p-6"
    >
      <Skeleton className="h-9 w-56" />
      <Skeleton className="h-10 w-full" />
      <Skeleton className="h-10 w-full" />
      <Skeleton className="h-10 w-full" />
      <Skeleton className="h-10 w-full" />
    </div>
  );
}

export function MobileCardList({ children }: { children: React.ReactNode }) {
  return <div className="grid gap-3 md:hidden">{children}</div>;
}

export function DesktopTableFrame({ children }: { children: React.ReactNode }) {
  return (
    <div className="hidden overflow-hidden rounded-xl border bg-card text-card-foreground shadow-sm md:block">
      {children}
    </div>
  );
}

export function WideDataTable({
  className,
  ...props
}: React.ComponentProps<typeof Table>) {
  return <Table className={cn('min-w-[48rem]', className)} {...props} />;
}

export function HiddenTableCaption({
  className,
  ...props
}: React.ComponentProps<typeof TableCaption>) {
  return <TableCaption className={cn('sr-only', className)} {...props} />;
}

export function RightAlignedHead({
  className,
  ...props
}: React.ComponentProps<typeof TableHead>) {
  return <TableHead className={cn('text-right', className)} {...props} />;
}

export function RightAlignedCell({
  className,
  ...props
}: React.ComponentProps<typeof TableCell>) {
  return <TableCell className={cn('text-right', className)} {...props} />;
}

export function TablePrimaryLink({
  className,
  ...props
}: React.ComponentProps<typeof Link>) {
  return (
    <Link
      className={cn(
        'font-medium text-foreground underline-offset-4 hover:underline focus-visible:rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary',
        className,
      )}
      {...props}
    />
  );
}

export function TableFixtureLink({
  className,
  ...props
}: React.ComponentProps<typeof Link>) {
  return (
    <Link
      className={cn(
        'block font-medium text-foreground no-underline transition-colors duration-150 ease-state-change hover:text-brand-accent hover:no-underline motion-reduce:transition-none focus-visible:rounded-sm focus-visible:outline-2 focus-visible:outline-ring',
        className,
      )}
      {...props}
    />
  );
}

export function CompactTableFrame({ children }: { children: React.ReactNode }) {
  return (
    <div className="overflow-hidden rounded-lg border border-brand-border bg-card">
      {children}
    </div>
  );
}

export function MatchHistoryRowLink({
  href,
  ariaLabel,
  children,
}: {
  href: string;
  ariaLabel: string;
  children: React.ReactNode;
}) {
  return (
    <Link
      href={href}
      aria-label={ariaLabel}
      className="group grid grid-cols-[minmax(0,1fr)_auto] items-center gap-4 rounded-sm text-brand-ink transition-colors duration-150 ease-state-change hover:text-brand-gold-ink motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
    >
      {children}
    </Link>
  );
}

export function MatchHistoryRowContent({
  children,
}: {
  children: React.ReactNode;
}) {
  return <span className="min-w-0">{children}</span>;
}

export function OpponentStatisticsList({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <dl aria-label={label} className="divide-y divide-brand-border">
      {children}
    </dl>
  );
}

export function OpponentStatisticsRow({
  label,
  value,
}: {
  label: string;
  value: string;
}) {
  return (
    <div className="flex items-center justify-between gap-4 py-2">
      <dt className="text-sm text-brand-copy">{label}</dt>
      <dd className="text-sm font-semibold tabular-nums">{value}</dd>
    </div>
  );
}

export function OpponentTableScrollRegion({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div
      role="region"
      aria-label={label}
      tabIndex={0}
      className="overflow-x-auto rounded-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary [&_[data-slot=table-container]]:overflow-visible"
    >
      {children}
    </div>
  );
}

export function OpponentTableTeamLink({
  href,
  children,
}: {
  href: string;
  children: React.ReactNode;
}) {
  return (
    <Link
      href={href}
      className="group inline-flex max-w-26 items-center gap-1 rounded-sm font-medium min-[360px]:max-w-[7.5rem] sm:max-w-52 sm:gap-2 md:max-w-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
    >
      {children}
    </Link>
  );
}

export function OpponentTableTeamCrest({
  image,
  fallbackLabel,
}: {
  image: React.ComponentProps<typeof MediaFrame>['image'];
  fallbackLabel: string;
}) {
  return (
    <MediaFrame
      image={image}
      fallbackLabel={fallbackLabel}
      variant="crestSmall"
      className="hidden sm:flex"
    />
  );
}

export function OpponentTableTeamName({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <span className="min-w-0 wrap-break-word whitespace-normal underline decoration-current/35 underline-offset-4 transition-colors duration-150 ease-state-change group-hover:text-brand-gold-ink group-hover:decoration-current motion-reduce:transition-none md:whitespace-nowrap">
      {children}
    </span>
  );
}

export function StatisticsLegendTerm({
  children,
}: {
  children: React.ReactNode;
}) {
  return <span className="whitespace-nowrap">{children}</span>;
}

export function MatchHistoryHeaderRow({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <TableRow className="border-b border-brand-border bg-brand-surface-subtle hover:bg-brand-surface-subtle">
      {children}
    </TableRow>
  );
}

export function MatchHistoryHead({
  children,
  align = 'left',
}: {
  children: React.ReactNode;
  align?: 'left' | 'right';
}) {
  return (
    <TableHead
      scope="col"
      className={cn(
        'h-auto px-4 py-2.5 text-xs font-medium tracking-[0.02em] text-brand-muted sm:px-5',
        align === 'right' ? 'text-right' : 'text-left',
      )}
    >
      {children}
    </TableHead>
  );
}

export function MatchHistoryRow({ children }: { children: React.ReactNode }) {
  return (
    <TableRow className="border-b border-brand-border transition-colors duration-150 ease-state-change last:border-b-0 hover:bg-brand-surface-subtle/60 motion-reduce:transition-none">
      {children}
    </TableRow>
  );
}

export function MatchHistoryCell({
  children,
  align = 'left',
}: {
  children: React.ReactNode;
  align?: 'left' | 'right';
}) {
  return (
    <TableCell
      className={cn(
        'px-4 py-3.5 align-middle sm:px-5',
        align === 'right'
          ? 'text-right whitespace-nowrap'
          : 'wrap-anywhere whitespace-normal',
      )}
    >
      {children}
    </TableCell>
  );
}

export function MatchHistoryTeams({ children }: { children: React.ReactNode }) {
  return (
    <div className="font-display text-sm font-semibold leading-5 sm:text-[0.9375rem]">
      {children}
    </div>
  );
}

export function MatchHistoryTeamText({
  children,
  isGoldgetters = false,
}: {
  children: React.ReactNode;
  isGoldgetters?: boolean;
}) {
  return (
    <span
      className={cn(
        'inline-block max-w-full',
        isGoldgetters ? 'text-brand-gold-ink' : 'text-brand-ink',
      )}
    >
      {children}
    </span>
  );
}

export function MatchHistoryTeamSeparator() {
  return <span className="font-normal text-brand-muted"> – </span>;
}

export function MatchHistoryMeta({ children }: { children: React.ReactNode }) {
  return (
    <div className="mt-1 flex flex-col gap-y-0.5 text-xs leading-4 text-brand-muted sm:flex-row sm:flex-wrap sm:items-center sm:gap-x-1.5">
      {children}
    </div>
  );
}

export function MatchHistoryMetaSeparator() {
  return (
    <span aria-hidden="true" className="hidden sm:inline">
      ·
    </span>
  );
}

export function MatchHistoryDate({
  children,
  dateTime,
}: {
  children: React.ReactNode;
  dateTime?: string | null;
}) {
  if (dateTime) {
    return (
      <time dateTime={dateTime} className="font-mono tabular-nums">
        {children}
      </time>
    );
  }
  return <span className="font-mono tabular-nums">{children}</span>;
}

export function MatchHistoryScore({ children }: { children: React.ReactNode }) {
  return (
    <span className="inline-flex min-w-12 items-center justify-end font-mono text-sm font-semibold tracking-[-0.02em] tabular-nums whitespace-nowrap text-brand-ink">
      {children}
    </span>
  );
}

export function MatchHistoryResultGroup({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="flex items-center justify-end gap-2.5 sm:gap-3">
      {children}
    </div>
  );
}

export const MATRIX_HEAT_CLASSES = [
  'bg-brand-surface/25 text-brand-muted',
  'bg-brand-accent/10',
  'bg-brand-accent/20',
  'bg-brand-accent/35',
  'bg-brand-accent/50',
  'bg-brand-accent/70 text-brand-accent-foreground',
] as const;

export function MatrixScrollRegion({
  label,
  minWidthRem,
  children,
}: {
  label: string;
  minWidthRem: number;
  children: React.ReactNode;
}) {
  return (
    <div
      aria-label={label}
      className="w-full max-w-full overflow-x-auto rounded-md border border-brand-border focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary [&_[data-slot=table-container]]:overflow-visible"
      role="region"
      style={
        { '--matrix-min-width': `${minWidthRem}rem` } as React.CSSProperties
      }
      tabIndex={0}
    >
      {children}
    </div>
  );
}

export function MatrixTable({
  ariaLabel,
  className,
  ...props
}: React.ComponentProps<typeof Table> & { ariaLabel: string }) {
  return (
    <Table
      aria-label={ariaLabel}
      className={cn(
        'w-full min-w-[max(100%,var(--matrix-min-width))] table-fixed border-separate border-spacing-0 text-xs',
        className,
      )}
      {...props}
    />
  );
}

export function MatrixColGroup({
  columnKeys,
}: {
  columnKeys: readonly string[];
}) {
  return (
    <colgroup>
      <col className="w-32 sm:w-36" />
      {columnKeys.map((key) => (
        <col key={key} />
      ))}
    </colgroup>
  );
}

export function MatrixRow({
  className,
  ...props
}: React.ComponentProps<typeof TableRow>) {
  return (
    <TableRow
      className={cn('border-b-0 hover:bg-transparent', className)}
      {...props}
    />
  );
}

export function MatrixCornerHead({
  className,
  ...props
}: React.ComponentProps<typeof TableHead>) {
  return (
    <TableHead
      scope="col"
      className={cn(
        'sticky left-0 z-20 h-auto w-32 border-r border-b border-brand-border bg-brand-surface p-1 text-left align-middle whitespace-normal sm:w-36 sm:p-2',
        className,
      )}
      {...props}
    />
  );
}

export function MatrixColumnHead({
  className,
  ...props
}: React.ComponentProps<typeof TableHead>) {
  return (
    <TableHead
      scope="col"
      className={cn(
        'h-24 border-b border-brand-border bg-brand-surface p-0.5 text-center align-bottom whitespace-normal sm:h-32 sm:p-1',
        className,
      )}
      {...props}
    />
  );
}

export function MatrixRowHead({
  className,
  ...props
}: React.ComponentProps<typeof TableHead>) {
  return (
    <TableHead
      scope="row"
      className={cn(
        'sticky left-0 z-10 h-auto border-r border-b border-brand-border bg-brand-surface p-1 text-left align-middle whitespace-normal sm:p-1.5',
        className,
      )}
      {...props}
    />
  );
}

export function MatrixHeatCell({
  intensity,
  outlined = false,
  className,
  ...props
}: React.ComponentProps<typeof TableCell> & {
  intensity: number;
  outlined?: boolean;
}) {
  const safeIntensity = Math.min(
    Math.max(intensity, 0),
    MATRIX_HEAT_CLASSES.length - 1,
  );
  return (
    <TableCell
      className={cn(
        'border-b border-brand-border px-0 py-2 text-center font-mono text-[11px] tabular-nums sm:text-xs',
        MATRIX_HEAT_CLASSES[safeIntensity],
        outlined && 'ring-1 ring-inset ring-brand-outline/60',
        className,
      )}
      {...props}
    />
  );
}
