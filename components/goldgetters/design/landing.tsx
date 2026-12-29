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

export function LandingMatchRow({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
      {children}
    </div>
  );
}

export function LandingMatchVersus({ children }: { children: ReactNode }) {
  return (
    <div className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-3 sm:gap-5">
      {children}
    </div>
  );
}

export function LandingMatchTeam({
  align = 'left',
  children,
}: {
  align?: 'left' | 'right';
  children: ReactNode;
}) {
  return (
    <div
      className={cn(
        'flex min-w-0 flex-col items-center gap-2 text-center sm:flex-row sm:gap-3',
        align === 'right'
          ? 'sm:flex-row-reverse sm:text-right'
          : 'sm:text-left',
      )}
    >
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
        'min-w-0 max-w-full break-words font-display text-sm font-semibold sm:text-base',
        isGoldgetters ? 'text-brand-gold-ink' : 'text-brand-ink',
      )}
    >
      {children}
    </span>
  );
}

export function LandingMatchScoreBlock({ children }: { children: ReactNode }) {
  return (
    <div className="flex shrink-0 flex-col items-center justify-center gap-1 text-center">
      {children}
    </div>
  );
}

export function LandingMatchScoreValue({ children }: { children: ReactNode }) {
  return (
    <span className="font-display text-2xl font-bold leading-none tracking-tight text-brand-ink tabular-nums sm:text-3xl">
      {children}
    </span>
  );
}

export function LandingMatchMeta({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-brand-muted">
      {children}
    </div>
  );
}

export function LandingFormRow({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-2 border-t border-brand-border pt-4">
      {children}
    </div>
  );
}

export function LandingFormBadges({ children }: { children: ReactNode }) {
  return <div className="flex flex-wrap items-center gap-1.5">{children}</div>;
}

export function LandingScorersPanel({ children }: { children: ReactNode }) {
  return (
    <div className="space-y-4 border-t border-brand-border pt-6">
      {children}
    </div>
  );
}

export function LandingScorersHeader({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      {children}
    </div>
  );
}

export function LandingScorersGrid({ children }: { children: ReactNode }) {
  return <ol className="grid grid-cols-1 gap-3 sm:grid-cols-3">{children}</ol>;
}

export function LandingScorerItem({
  rank,
  initials,
  name,
  summary,
}: {
  rank: number;
  initials: string;
  name: string;
  summary: string;
}) {
  return (
    <li className="flex min-w-0 items-center gap-3 rounded-xl border border-brand-border bg-brand-surface p-3.5">
      <span className="relative inline-flex size-10 shrink-0 items-center justify-center rounded-full border border-brand-border bg-brand-surface-subtle font-display text-xs font-semibold text-brand-ink">
        <span aria-hidden="true">{initials}</span>
        <span className="sr-only">{rank}.</span>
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
    <dl className="flex flex-wrap gap-x-8 gap-y-4 border-t border-brand-border pt-6">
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

export function LandingRosterGrid({ children }: { children: ReactNode }) {
  return (
    <div className="grid grid-cols-1 items-stretch gap-5 sm:grid-cols-2 lg:grid-cols-4">
      {children}
    </div>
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
  return <div className="flex flex-col gap-2 p-4">{children}</div>;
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
