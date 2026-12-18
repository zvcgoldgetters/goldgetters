import React from 'react';

export function GoldgettersToolbar({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-4">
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
