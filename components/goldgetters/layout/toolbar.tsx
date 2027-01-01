import React from 'react';
import { cn } from '@/components/ui/utils';

export function GoldgettersResponsiveRow({
  children,
  compact = false,
}: {
  children: React.ReactNode;
  compact?: boolean;
}) {
  return (
    <div
      className={cn(
        'flex flex-col items-start sm:flex-row sm:items-center',
        compact
          ? 'w-full gap-1.5 sm:w-auto sm:gap-3'
          : 'gap-4 sm:justify-between',
      )}
    >
      {children}
    </div>
  );
}

export function GoldgettersToolbar({
  children,
  divider,
}: {
  children: React.ReactNode;
  divider?: 'sm' | 'md';
}) {
  return (
    <div
      className={cn(
        'flex flex-wrap items-center justify-between gap-4',
        divider && 'border-t border-border',
        divider === 'sm' && 'pt-3',
        divider === 'md' && 'pt-4',
      )}
    >
      {children}
    </div>
  );
}

export function GoldgettersToolbarGroup({
  children,
}: {
  children: React.ReactNode;
}) {
  return <div className="flex flex-wrap items-center gap-3">{children}</div>;
}

export function GoldgettersCenteredRow({
  children,
}: {
  children: React.ReactNode;
}) {
  return <div className="mt-3 flex justify-center">{children}</div>;
}

export function GoldgettersAnchorNav({
  children,
  'aria-label': ariaLabel,
}: {
  children: React.ReactNode;
  'aria-label': string;
}) {
  return (
    <nav aria-label={ariaLabel} className="flex flex-wrap items-center gap-2">
      {children}
    </nav>
  );
}
