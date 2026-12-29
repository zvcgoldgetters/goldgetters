import type { ReactNode } from 'react';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { cn } from '@/lib/utils';
import { GoldgettersContainer } from '@/components/goldgetters/layout/container';
import { DisplayTitle, SectionLabel } from './typography';

export function LandingBand({
  id,
  headingId,
  tone = 'default',
  children,
}: {
  id?: string;
  headingId: string;
  tone?: 'default' | 'subtle';
  children: ReactNode;
}) {
  return (
    <section
      id={id}
      aria-labelledby={headingId}
      className={cn(
        'border-t border-brand-border py-12 sm:py-16 lg:py-20',
        tone === 'subtle' ? 'bg-brand-surface-subtle/50' : 'bg-transparent',
      )}
    >
      <GoldgettersContainer width="default">{children}</GoldgettersContainer>
    </section>
  );
}

export function LandingAccentBar() {
  return (
    <span
      aria-hidden="true"
      className="block h-1 w-10 rounded-full bg-brand-accent"
    />
  );
}

export function LandingSectionHeader({
  headingId,
  label,
  title,
  subtitle,
  action,
}: {
  headingId: string;
  label: string;
  title: string;
  subtitle?: string;
  action?: ReactNode;
}) {
  return (
    <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0 space-y-2">
        <SectionLabel>{label}</SectionLabel>
        <DisplayTitle asChild size="intro">
          <h2 id={headingId}>{title}</h2>
        </DisplayTitle>
        {subtitle ? (
          <p className="max-w-2xl text-base leading-7 text-brand-copy">
            {subtitle}
          </p>
        ) : null}
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  );
}

export function LandingMatchGrid({ children }: { children: ReactNode }) {
  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:gap-5">
      {children}
    </div>
  );
}

export function LandingMatchSpotlightCard({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <div className="relative flex min-w-0 flex-col justify-between gap-6 overflow-hidden rounded-[20px] border border-brand-accent/35 bg-brand-surface-warm bg-[image:radial-gradient(ellipse_at_50%_0%,rgb(212_175_55_/_0.18),transparent_64%)] p-5 shadow-sm sm:p-7 lg:col-span-7">
      {children}
    </div>
  );
}

export function LandingMatchTopMeta({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      {children}
    </div>
  );
}

export function LandingMatchVersus({ children }: { children: ReactNode }) {
  return (
    <div className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-3 py-2 text-center sm:gap-5">
      {children}
    </div>
  );
}

export function LandingMatchTeam({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col items-center gap-3 text-center">
      {children}
    </div>
  );
}

export function LandingMatchCrestRing({ children }: { children: ReactNode }) {
  return (
    <div className="flex size-[68px] shrink-0 items-center justify-center p-1.5 sm:size-[76px] sm:p-2">
      {children}
    </div>
  );
}

export function LandingMatchTeamName({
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

export function LandingMatchScoreBlock({ children }: { children: ReactNode }) {
  return (
    <div className="flex shrink-0 flex-col items-center justify-center gap-1.5 text-center">
      {children}
    </div>
  );
}

export function LandingMatchScoreValue({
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

export function LandingMatchFooter({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-brand-border pt-4 text-sm text-brand-copy">
      {children}
    </div>
  );
}

export function LandingMatchSideStack({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-4 lg:col-span-5">{children}</div>
  );
}

export function LandingMatchSidePanel({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-col gap-4 rounded-[20px] border border-brand-border bg-brand-surface-warm p-5 shadow-sm">
      {children}
    </div>
  );
}

export function LandingFormRow({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      {children}
    </div>
  );
}

export function LandingFormBadges({ children }: { children: ReactNode }) {
  return <div className="flex flex-wrap items-center gap-1.5">{children}</div>;
}

export function LandingUpcomingSection({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-col gap-3 border-t border-brand-border pt-4">
      {children}
    </div>
  );
}

export function LandingPanelHeader({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      {children}
    </div>
  );
}

export function LandingUpcomingList({ children }: { children: ReactNode }) {
  return (
    <ul role="list" className="flex flex-col gap-2">
      {children}
    </ul>
  );
}

export function LandingUpcomingItem({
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

export function LandingScorersList({ children }: { children: ReactNode }) {
  return (
    <ol role="list" className="flex flex-col gap-2">
      {children}
    </ol>
  );
}

export function LandingScorerItem({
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

export function LandingSplitGrid({ children }: { children: ReactNode }) {
  return (
    <div className="grid grid-cols-1 items-center gap-8 lg:grid-cols-12 lg:gap-12">
      {children}
    </div>
  );
}

export function LandingSplitColumn({ children }: { children: ReactNode }) {
  return <div className="min-w-0 lg:col-span-6">{children}</div>;
}

export function LandingClubCopy({ children }: { children: ReactNode }) {
  return <div className="space-y-5">{children}</div>;
}

export function LandingClubStats({ children }: { children: ReactNode }) {
  return (
    <dl className="grid grid-cols-2 gap-x-6 gap-y-5 border-t border-brand-border pt-6 sm:grid-cols-4">
      {children}
    </dl>
  );
}

export function LandingClubStat({
  value,
  label,
}: {
  value: string;
  label: string;
}) {
  return (
    <div className="min-w-0 space-y-1">
      <dt className="text-xs font-medium tracking-[0.04em] text-brand-muted uppercase">
        {label}
      </dt>
      <dd className="break-words font-display text-xl font-bold text-brand-ink tabular-nums sm:text-2xl">
        {value}
      </dd>
    </div>
  );
}

export function LandingNewsGrid({
  single = false,
  children,
}: {
  single?: boolean;
  children: ReactNode;
}) {
  return (
    <div
      className={cn(
        'grid grid-cols-1 gap-5',
        single ? 'md:max-w-xl' : 'md:grid-cols-3',
      )}
    >
      {children}
    </div>
  );
}

export function LandingNewsCardLink({
  href,
  children,
}: {
  href: string;
  children: ReactNode;
}) {
  return (
    <Link
      href={href}
      className="block h-full rounded-2xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
    >
      {children}
    </Link>
  );
}

export function LandingNewsExcerpt({ children }: { children: ReactNode }) {
  return (
    <p className="line-clamp-2 text-sm leading-6 text-brand-copy">{children}</p>
  );
}

export function LandingAlbumGrid({
  single = false,
  children,
}: {
  single?: boolean;
  children: ReactNode;
}) {
  return (
    <div
      className={cn(
        'grid grid-cols-1 gap-5',
        single ? 'md:max-w-xl' : 'md:grid-cols-3',
      )}
    >
      {children}
    </div>
  );
}

export function LandingAlbumMetaRow({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-brand-muted">
      {children}
    </div>
  );
}

export function LandingAlbumCardLink({
  href,
  children,
}: {
  href: string;
  children: ReactNode;
}) {
  return (
    <Link
      href={href}
      className="block h-full rounded-2xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
    >
      {children}
    </Link>
  );
}

export function LandingCardBody({ children }: { children: ReactNode }) {
  return <div className="flex flex-col gap-2 p-4 sm:p-5">{children}</div>;
}

export function LandingActionStack({ children }: { children: ReactNode }) {
  return <div className="mt-6 flex flex-col gap-3">{children}</div>;
}

export function LandingActionCard({
  href,
  title,
  body,
}: {
  href: string;
  title: string;
  body: string;
}) {
  return (
    <Link
      href={href}
      className="group flex min-h-14 items-center justify-between gap-4 rounded-2xl border border-brand-border bg-brand-surface px-5 py-4 transition-colors duration-150 ease-state-change hover:border-brand-outline hover:bg-brand-surface-warm motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
    >
      <span className="min-w-0 space-y-0.5">
        <span className="block font-display text-base font-semibold text-brand-ink">
          {title}
        </span>
        <span className="block text-sm text-brand-muted">{body}</span>
      </span>
      <ArrowRight
        aria-hidden="true"
        className="size-4 shrink-0 text-brand-muted transition-colors duration-150 ease-state-change group-hover:text-brand-ink motion-reduce:transition-none"
      />
    </Link>
  );
}

export function LandingSectionLink({
  href,
  children,
}: {
  href: string;
  children: ReactNode;
}) {
  return (
    <Link
      href={href}
      className="inline-flex min-h-11 items-center gap-1.5 rounded-lg text-sm font-medium text-brand-ink transition-colors duration-150 ease-state-change hover:text-brand-gold-ink motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
    >
      {children}
      <ArrowRight aria-hidden="true" className="size-4 shrink-0" />
    </Link>
  );
}
