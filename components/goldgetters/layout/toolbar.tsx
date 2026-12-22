import React from 'react';
import { cn } from '@/lib/utils';

export function GoldgettersToolbar({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        'flex flex-wrap items-center justify-between gap-4',
        className,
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

export function GoldgettersResultCell({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="flex items-center justify-end gap-2 tabular-nums">
      {children}
    </div>
  );
}

export function GoldgettersSpreadRow({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="flex items-center justify-between gap-2">{children}</div>
  );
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
