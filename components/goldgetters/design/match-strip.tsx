import React from 'react';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';

export function MatchHeroStrip({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        'flex flex-col justify-between gap-6 rounded-[20px] border border-brand-border bg-brand-surface-warm p-6 shadow-sm lg:flex-row lg:items-center',
        className,
      )}
      {...props}
    />
  );
}

export function MatchHeroVersus({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        'flex flex-wrap items-center justify-start gap-3 lg:justify-center',
        className,
      )}
      {...props}
    />
  );
}

export function MatchFixtureCell({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        'grid min-w-[18rem] grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-3 overflow-hidden',
        className,
      )}
      {...props}
    />
  );
}

export function MatchTeamSide({
  align = 'left',
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement> & {
  align?: 'left' | 'right';
}) {
  return (
    <div
      className={cn(
        'flex min-w-0 items-center gap-2',
        align === 'right'
          ? 'justify-end text-right'
          : 'justify-start text-left',
        className,
      )}
      {...props}
    />
  );
}

export function MatchScoreCell({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn('inline-flex items-center justify-end gap-2', className)}
      {...props}
    />
  );
}

export function MatchListLoadingPlaceholder() {
  return (
    <div aria-hidden="true" className="space-y-6">
      <Skeleton className="h-9 w-64" />
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <Skeleton className="h-64 w-full" />
        <Skeleton className="h-64 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    </div>
  );
}

export function MatchTypeSelect({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: readonly { value: string; label: string }[];
  onChange: (value: string) => void;
}) {
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger aria-label={label} className="w-full sm:w-auto">
        <SelectValue placeholder={label} />
      </SelectTrigger>
      <SelectContent position="popper">
        {options.map((option) => (
          <SelectItem key={option.value} value={option.value}>
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

export function MatchScoreboard({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        'grid grid-cols-1 items-center gap-6 md:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]',
        className,
      )}
      {...props}
    />
  );
}

export function MatchScoreboardSide({
  align = 'left',
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement> & {
  align?: 'left' | 'right';
}) {
  return (
    <div
      className={cn(
        'flex min-w-0 items-center gap-4',
        align === 'right'
          ? 'justify-start text-left md:flex-row-reverse md:text-right'
          : 'justify-start text-left',
        className,
      )}
      {...props}
    />
  );
}

export function MatchScoreboardCenter({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center gap-2 text-center',
        className,
      )}
      {...props}
    />
  );
}

export function MatchScoreboardValue({
  className,
  ...props
}: React.HTMLAttributes<HTMLHeadingElement>) {
  return (
    <h1
      className={cn(
        'font-display text-4xl font-bold tracking-tight text-brand-ink tabular-nums md:text-5xl',
        className,
      )}
      {...props}
    />
  );
}

export function MatchVenueAside({
  className,
  ...props
}: React.HTMLAttributes<HTMLElement>) {
  return <section className={cn('self-start', className)} {...props} />;
}

export function MatchTimeline({
  className,
  ...props
}: React.HTMLAttributes<HTMLOListElement>) {
  return (
    <ol
      className={cn(
        'relative ml-2 space-y-4 border-l border-brand-border pl-5',
        className,
      )}
      {...props}
    />
  );
}

export function MatchTimelineItem({
  tone = 'gold',
  className,
  children,
  ...props
}: React.LiHTMLAttributes<HTMLLIElement> & {
  tone?: 'gold' | 'neutral';
}) {
  return (
    <li className={cn('relative flex items-start gap-3', className)} {...props}>
      <span
        aria-hidden="true"
        className={cn(
          'absolute -left-[25px] top-1.5 size-2.5 rounded-full ring-4 ring-brand-surface',
          tone === 'gold' ? 'bg-brand-accent' : 'bg-brand-muted',
        )}
      />
      {children}
    </li>
  );
}

export function MatchPlayerChip({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        'flex items-center gap-3 rounded-lg border border-brand-border bg-brand-surface px-3 py-2.5',
        className,
      )}
      {...props}
    />
  );
}

export function MatchPlayerNumber({
  className,
  ...props
}: React.HTMLAttributes<HTMLSpanElement>) {
  return (
    <span
      className={cn(
        'ml-auto font-mono text-sm font-medium text-brand-gold-ink tabular-nums',
        className,
      )}
      {...props}
    />
  );
}

export function MatchTypeAvatarFrame({
  label,
  tone = 'subtle',
  children,
}: {
  label: string;
  tone?: 'gold' | 'subtle';
  children: React.ReactNode;
}) {
  return (
    <span
      title={label}
      aria-label={label}
      tabIndex={0}
      className={cn(
        'group relative inline-flex size-8 shrink-0 items-center justify-center rounded-full border border-brand-border/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-accent',
        tone === 'gold'
          ? 'bg-brand-gold-tint text-brand-gold-ink'
          : 'bg-brand-surface-subtle text-brand-muted',
      )}
    >
      {children}
      <span className="sr-only">{label}</span>
      <span
        aria-hidden="true"
        className="pointer-events-none absolute bottom-full left-0 z-20 mb-2 whitespace-nowrap rounded-md bg-brand-ink px-2 py-1 text-xs font-medium text-brand-surface opacity-0 shadow-sm transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100"
      >
        {label}
      </span>
    </span>
  );
}

export function MatchOutcomeBar({
  ariaLabel,
  winPct,
  drawPct,
  lossPct,
}: {
  ariaLabel: string;
  winPct: number;
  drawPct: number;
  lossPct: number;
}) {
  return (
    <svg
      role="img"
      aria-label={ariaLabel}
      viewBox="0 0 100 10"
      preserveAspectRatio="none"
      className="h-2.5 w-full min-w-40 overflow-hidden rounded-full bg-brand-surface-subtle"
    >
      {winPct > 0 ? (
        <rect
          x={0}
          y={0}
          width={winPct}
          height={10}
          className="fill-brand-success"
        />
      ) : null}
      {drawPct > 0 ? (
        <rect
          x={winPct}
          y={0}
          width={drawPct}
          height={10}
          className="fill-brand-accent"
        />
      ) : null}
      {lossPct > 0 ? (
        <rect
          x={winPct + drawPct}
          y={0}
          width={lossPct}
          height={10}
          className="fill-destructive"
        />
      ) : null}
    </svg>
  );
}

export function VisuallyHidden({ children }: { children: React.ReactNode }) {
  return <span className="sr-only">{children}</span>;
}
