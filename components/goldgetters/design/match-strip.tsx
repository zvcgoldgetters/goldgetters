import React from 'react';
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
        'grid min-w-[14rem] grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-3',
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

export function SeasonPillSelect({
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
    <label className="inline-flex items-center gap-2 rounded-full border border-gold/40 bg-brand-gold-tint px-3 py-1 text-xs font-medium text-brand-gold-tint-foreground">
      <span className="sr-only">{label}</span>
      <select
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="cursor-pointer bg-transparent text-xs font-medium text-brand-gold-tint-foreground focus:outline-none"
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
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
    <label className="inline-flex items-center gap-2 rounded-lg border border-brand-border bg-brand-surface px-3 py-1.5 text-sm text-brand-ink">
      <span className="sr-only">{label}</span>
      <select
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="cursor-pointer bg-transparent text-sm text-brand-ink focus:outline-none"
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  );
}
