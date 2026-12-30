import type { ReactNode } from 'react';
import Link from 'next/link';
import { TableRow } from '@/components/ui/table';
import { cn } from '@/components/ui/utils';
import { WideDataTable } from './data-table';

const PLAYER_MATCH_COLUMN_WIDTHS = [
  'w-[11%]',
  'w-[29%]',
  'w-[18%]',
  'w-[5%]',
  'w-[5%]',
  'w-[7%]',
  'w-[11%]',
  'w-[14%]',
] as const;

export function PlayerChartInset({ children }: { children: ReactNode }) {
  return <div className="px-4 pt-8 pb-1">{children}</div>;
}

export function PlayerMatchTable({ children }: { children: ReactNode }) {
  return (
    <WideDataTable className="w-full min-w-0 table-fixed">
      {children}
    </WideDataTable>
  );
}

export function PlayerMatchTableColumns() {
  return (
    <colgroup>
      {PLAYER_MATCH_COLUMN_WIDTHS.map((width, index) => (
        <col key={`player-match-column-${index}`} className={width} />
      ))}
    </colgroup>
  );
}

export function PlayerHeroLayout({ children }: { children: ReactNode }) {
  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center">
      {children}
    </div>
  );
}

export function PlayerIdentityRow({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:gap-6">
      {children}
    </div>
  );
}

export function PlayerIdentityPortrait({ children }: { children: ReactNode }) {
  return <div className="w-28 shrink-0 sm:w-32">{children}</div>;
}

export function PlayerKpiGrid({ children }: { children: ReactNode }) {
  return (
    <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
      {children}
    </dl>
  );
}

export function PlayerKpiItem({
  label,
  value,
  sublabel,
  compact = false,
}: {
  label: string;
  value: string | number;
  sublabel?: string;
  compact?: boolean;
}) {
  const isLongValue = compact || String(value).length >= 7;

  return (
    <div className="flex min-w-0 flex-col gap-1 rounded-lg border border-brand-border bg-brand-surface px-3 py-2.5 sm:px-3.5">
      <dt className="min-w-0 truncate text-xs font-medium tracking-[0.02em] text-brand-muted">
        {label}
      </dt>
      <dd className="flex min-w-0 flex-col gap-0.5">
        <span
          className={cn(
            'min-w-0 font-mono font-bold leading-none whitespace-nowrap text-brand-ink tabular-nums',
            isLongValue
              ? 'text-base sm:text-lg lg:text-base xl:text-lg'
              : 'text-xl sm:text-2xl',
          )}
        >
          {value}
        </span>
        {sublabel ? (
          <span className="min-w-0 font-mono text-xs text-brand-muted tabular-nums">
            {sublabel}
          </span>
        ) : null}
      </dd>
    </div>
  );
}

export function ClickableMatchRow({ children }: { children: ReactNode }) {
  return (
    <TableRow className="relative border-b border-brand-border transition-colors duration-150 ease-state-change last:border-b-0 hover:bg-brand-surface-subtle/70 has-[a:focus-visible]:bg-brand-surface-subtle/70 has-[a:focus-visible]:outline-2 has-[a:focus-visible]:-outline-offset-2 has-[a:focus-visible]:outline-primary motion-reduce:transition-none">
      {children}
    </TableRow>
  );
}

export function StretchedMatchRowLink({
  href,
  children,
}: {
  href: string;
  children: ReactNode;
}) {
  return (
    <Link
      href={href}
      className="text-brand-ink no-underline transition-colors duration-150 ease-state-change after:absolute after:inset-0 after:content-[''] hover:text-brand-gold-ink focus-visible:outline-none motion-reduce:transition-none"
    >
      {children}
    </Link>
  );
}

export function MobileTableFrame({ children }: { children: ReactNode }) {
  return (
    <div className="overflow-hidden rounded-lg border border-brand-border bg-card md:hidden">
      {children}
    </div>
  );
}

export function PlayerTableScrollRegion({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <div
      role="region"
      aria-label={label}
      tabIndex={0}
      className="overflow-x-auto rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary [&_[data-slot=table-container]]:overflow-visible"
    >
      {children}
    </div>
  );
}

export function PlayerInlineLink({
  href,
  children,
  className,
}: {
  href: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <Link
      href={href}
      className={cn(
        'rounded-sm text-brand-ink underline decoration-current/35 underline-offset-4 transition-colors duration-150 ease-state-change hover:text-brand-gold-ink hover:decoration-current motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary',
        className,
      )}
    >
      {children}
    </Link>
  );
}
