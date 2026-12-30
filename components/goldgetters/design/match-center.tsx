import type { ReactNode } from 'react';
import Link from 'next/link';
import { cn } from '@/components/ui/utils';

export function MatchCenterGrid({ children }: { children: ReactNode }) {
  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:gap-5">
      {children}
    </div>
  );
}

export function MatchSpotlightCard({ children }: { children: ReactNode }) {
  return (
    <div className="relative flex min-w-0 flex-col justify-between gap-6 overflow-hidden rounded-[20px] border border-brand-accent/35 bg-brand-surface-warm bg-[image:radial-gradient(ellipse_at_50%_0%,rgb(212_175_55_/_0.18),transparent_64%)] p-5 shadow-sm sm:p-7 lg:col-span-7">
      {children}
    </div>
  );
}

export function MatchTopMeta({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      {children}
    </div>
  );
}

export function MatchVersus({ children }: { children: ReactNode }) {
  return (
    <div className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-3 py-2 text-center sm:gap-5">
      {children}
    </div>
  );
}

export function MatchTeam({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col items-center gap-3 text-center">
      {children}
    </div>
  );
}

export function MatchCrestRing({ children }: { children: ReactNode }) {
  return (
    <div className="flex size-[68px] shrink-0 items-center justify-center p-1.5 sm:size-[76px] sm:p-2">
      {children}
    </div>
  );
}

export function MatchTeamName({
  isGoldgetters = false,
  children,
}: {
  isGoldgetters?: boolean;
  children: ReactNode;
}) {
  return (
    <span
      className={cn(
        'min-w-0 max-w-full break-words font-display text-sm font-bold leading-snug sm:text-base',
        isGoldgetters ? 'text-brand-gold-ink' : 'text-brand-ink',
      )}
    >
      {children}
    </span>
  );
}

export function MatchScoreBlock({ children }: { children: ReactNode }) {
  return (
    <div className="flex shrink-0 flex-col items-center justify-center gap-1.5 text-center">
      {children}
    </div>
  );
}

export function MatchScoreValue({
  homeScore,
  awayScore,
}: {
  homeScore: number;
  awayScore: number;
}) {
  return (
    <span className="font-mono text-3xl font-extrabold leading-none tracking-tight text-brand-ink tabular-nums sm:text-5xl">
      <span>{homeScore}</span>
      <span className="mx-1 text-brand-gold-ink" aria-hidden="true">
        –
      </span>
      <span className="sr-only"> tot </span>
      <span>{awayScore}</span>
    </span>
  );
}

export function MatchFooter({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-brand-border pt-4 text-sm text-brand-copy">
      {children}
    </div>
  );
}

export function MatchSideStack({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-4 lg:col-span-5">{children}</div>
  );
}

export function MatchSidePanel({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-col gap-4 rounded-[20px] border border-brand-border bg-brand-surface-warm p-5 shadow-sm">
      {children}
    </div>
  );
}

export function FormRow({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      {children}
    </div>
  );
}

export function FormBadges({ children }: { children: ReactNode }) {
  return <div className="flex flex-wrap items-center gap-1.5">{children}</div>;
}

export function UpcomingSection({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-col gap-3 border-t border-brand-border pt-4">
      {children}
    </div>
  );
}

export function PanelHeader({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      {children}
    </div>
  );
}

export function UpcomingList({ children }: { children: ReactNode }) {
  return (
    <ul role="list" className="flex flex-col gap-2">
      {children}
    </ul>
  );
}

export function UpcomingItem({
  href,
  dateLabel,
  title,
  meta,
  badge,
}: {
  href: string;
  dateLabel: string;
  title: string;
  meta: string;
  badge: string;
}) {
  return (
    <li>
      <Link
        href={href}
        className="grid min-h-14 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 rounded-xl border border-brand-border bg-brand-surface px-3.5 py-2.5 transition-colors duration-150 ease-state-change hover:border-brand-outline motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
      >
        <span className="font-mono text-xs font-bold text-brand-gold-ink tabular-nums">
          {dateLabel}
        </span>
        <span className="min-w-0">
          <span className="block truncate font-display text-sm font-semibold text-brand-ink">
            {title}
          </span>
          <span className="block truncate text-xs text-brand-muted">
            {meta}
          </span>
        </span>
        <span className="shrink-0 rounded-full border border-brand-border bg-brand-surface-subtle px-2.5 py-0.5 text-xs font-medium text-brand-copy">
          {badge}
        </span>
      </Link>
    </li>
  );
}

export function ScorersList({ children }: { children: ReactNode }) {
  return (
    <ol role="list" className="flex flex-col gap-2">
      {children}
    </ol>
  );
}

export function ScorerItem({
  initials,
  name,
  summary,
}: {
  initials: string;
  name: string;
  summary: string;
}) {
  return (
    <li className="flex min-w-0 items-center gap-3 rounded-xl border border-brand-border bg-brand-surface px-3.5 py-2.5">
      <span
        aria-hidden="true"
        className="inline-flex size-9 shrink-0 items-center justify-center rounded-full border border-brand-border bg-brand-surface-subtle font-display text-xs font-semibold text-brand-ink"
      >
        {initials}
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate font-display text-sm font-semibold text-brand-ink">
          {name}
        </p>
        <p className="font-mono text-xs text-brand-muted tabular-nums">
          {summary}
        </p>
      </div>
    </li>
  );
}
