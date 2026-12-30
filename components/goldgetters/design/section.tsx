import type { ReactNode } from 'react';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { cn } from '@/components/ui/utils';
import { GoldgettersContainer } from '@/components/goldgetters/layout/container';
import { DisplayTitle, SectionLabel } from './typography';

export function SectionBand({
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

export function AccentBar() {
  return (
    <span
      aria-hidden="true"
      className="block h-1 w-10 rounded-full bg-brand-accent"
    />
  );
}

export function SectionHeader({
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

export function SplitGrid({ children }: { children: ReactNode }) {
  return (
    <div className="grid grid-cols-1 items-center gap-8 lg:grid-cols-12 lg:gap-12">
      {children}
    </div>
  );
}

export function SplitColumn({ children }: { children: ReactNode }) {
  return <div className="min-w-0 lg:col-span-6">{children}</div>;
}

export function FeatureCopy({ children }: { children: ReactNode }) {
  return <div className="space-y-5">{children}</div>;
}

export function StatGrid({ children }: { children: ReactNode }) {
  return (
    <dl className="grid grid-cols-2 gap-x-6 gap-y-5 border-t border-brand-border pt-6 sm:grid-cols-4">
      {children}
    </dl>
  );
}

export function StatItem({ value, label }: { value: string; label: string }) {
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

export function ActionStack({ children }: { children: ReactNode }) {
  return <div className="mt-6 flex flex-col gap-3">{children}</div>;
}

export function ActionCard({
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

export function SectionLink({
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
