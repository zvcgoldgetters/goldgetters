import React from 'react';
import Link from 'next/link';
import { ArrowDown, ArrowUp, ArrowUpDown, Medal } from 'lucide-react';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableCaption,
  TableCell,
  TableHead,
} from '@/components/ui/table';
import {
  clampRatio,
  formatInvertedHeatmapBg,
  formatNegativeHeatmapBg,
  formatPositiveHeatmapBg,
  type MedalRank,
  type SortDirection,
} from '@/lib/statistics-presentation';
import { cn } from '@/lib/utils';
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
        'inline-flex items-center gap-1 text-xs font-medium tracking-[0.02em] transition-colors hover:text-brand-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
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

const MEDAL_CONFIG: Record<MedalRank, { color: string; label: string }> = {
  gold: { color: '#D4AF37', label: '1e plaats' },
  silver: { color: '#94A3B8', label: '2e plaats' },
  bronze: { color: '#CD7F32', label: '3e plaats' },
};

function getNumericCellPresentation({
  ratio,
  tone,
  isZero,
}: {
  ratio?: number;
  tone: NumericCellTone;
  isZero: boolean;
}): {
  cellClass: string;
  textClass: string;
  heatmapBg?: string;
} {
  if (isZero || ratio === 0) {
    return {
      cellClass: '',
      textClass: 'text-muted-foreground/30',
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
  medal,
}: {
  children: React.ReactNode;
  ratio?: number;
  tone?: NumericCellTone;
  isZero?: boolean;
  medal?: MedalRank;
}) {
  const clampedRatio = ratio !== undefined ? clampRatio(ratio) : undefined;
  const { cellClass, textClass, heatmapBg } = getNumericCellPresentation({
    ratio: clampedRatio,
    tone,
    isZero,
  });
  const medalConfig = medal !== undefined ? MEDAL_CONFIG[medal] : undefined;

  return (
    <TableCell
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

export function StickyTextCell({
  children,
  title,
  className,
}: {
  children: React.ReactNode;
  title?: string;
  className?: string;
}) {
  return (
    <TableCell
      title={title}
      className={cn(
        'sticky left-0 z-10 max-w-36 truncate border-r border-border/40 bg-card px-2 font-medium whitespace-nowrap text-brand-ink md:static md:bg-transparent',
        className,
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

export function TableCellStack({ children }: { children: React.ReactNode }) {
  return <div className="flex min-w-48 flex-col gap-1">{children}</div>;
}

export function TablePrimaryLink({
  className,
  ...props
}: React.ComponentProps<typeof Link>) {
  return (
    <Link
      className={cn(
        'font-medium text-foreground underline-offset-4 hover:underline focus-visible:rounded-sm focus-visible:outline-2 focus-visible:outline-ring',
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
        'block font-medium text-foreground no-underline transition-colors hover:text-brand-accent hover:no-underline focus-visible:rounded-sm focus-visible:outline-2 focus-visible:outline-ring',
        className,
      )}
      {...props}
    />
  );
}

export function TableCellMeta({ children }: { children: React.ReactNode }) {
  return <span className="text-xs text-muted-foreground">{children}</span>;
}
