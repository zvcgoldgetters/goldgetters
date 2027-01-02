import React, { type CSSProperties } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { cn } from '@/components/ui/utils';
import { GoldgettersBadge } from './badge';
import { MonoText } from './typography';

const COMPACT_AVATAR_PX = 20;
const MEDIUM_AVATAR_PX = 32;
const SILVER_RANK = 2;
const BRONZE_RANK = 3;

function getAvatarRingClass(size: 'sm' | 'md', highlight: boolean): string {
  if (size !== 'md') {
    return '';
  }
  return highlight ? 'ring-2 ring-brand-accent/70' : 'ring-1 ring-brand-border';
}

export function AvatarCircle({
  image,
  fallback,
  size = 'sm',
  highlight = false,
}: {
  image?: { src: string; alt: string } | null;
  fallback: string;
  size?: 'sm' | 'md';
  highlight?: boolean;
}) {
  const dimension = size === 'md' ? MEDIUM_AVATAR_PX : COMPACT_AVATAR_PX;
  const sizeClass = size === 'md' ? 'size-8' : 'size-5';
  const ringClass = getAvatarRingClass(size, highlight);

  if (image) {
    return (
      <Image
        src={image.src}
        alt={image.alt}
        width={dimension}
        height={dimension}
        unoptimized
        className={cn(
          sizeClass,
          ringClass,
          'shrink-0 rounded-full object-cover object-top',
        )}
      />
    );
  }

  if (size === 'md') {
    return (
      <span
        aria-hidden="true"
        className={cn(
          sizeClass,
          ringClass,
          'flex shrink-0 items-center justify-center rounded-full font-display text-xs font-semibold tracking-tight',
          highlight
            ? 'bg-brand-gold-tint text-brand-gold-ink'
            : 'bg-brand-surface-subtle text-brand-ink',
        )}
      >
        {fallback}
      </span>
    );
  }

  return (
    <span
      aria-hidden="true"
      className="flex size-5 shrink-0 items-center justify-center rounded-full bg-brand-surface-warm text-[10px] font-semibold"
    >
      {fallback}
    </span>
  );
}

function getProfileLinkGapClass(vertical: boolean, size: 'sm' | 'md'): string {
  if (vertical) {
    return 'flex-col justify-end gap-1';
  }
  return size === 'md' ? 'gap-2' : 'gap-1.5';
}

export function ProfileLink({
  href,
  title,
  ariaLabel,
  vertical = false,
  size = 'sm',
  children,
}: {
  href: string;
  title?: string;
  ariaLabel: string;
  vertical?: boolean;
  size?: 'sm' | 'md';
  children: React.ReactNode;
}) {
  return (
    <Link
      href={href}
      title={title}
      aria-label={ariaLabel}
      className={cn(
        'flex min-w-0 items-center rounded-md text-brand-ink hover:text-brand-gold-ink hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary',
        getProfileLinkGapClass(vertical, size),
      )}
    >
      {children}
    </Link>
  );
}

export function ProfileLinkLabel({
  vertical = false,
  size = 'sm',
  children,
}: {
  vertical?: boolean;
  size?: 'sm' | 'md';
  children: React.ReactNode;
}) {
  if (vertical) {
    return (
      <span className="[writing-mode:vertical-rl] rotate-180 text-[11px] leading-none sm:text-xs">
        {children}
      </span>
    );
  }
  return (
    <span
      className={cn(
        'min-w-0 truncate',
        size === 'md' ? 'text-sm font-medium' : 'text-[11px] sm:text-xs',
      )}
    >
      {children}
    </span>
  );
}

function getRankBadgeClass(rank: number): string {
  if (rank === 1) {
    return 'bg-brand-accent text-brand-accent-foreground';
  }
  if (rank === SILVER_RANK) {
    return 'bg-brand-surface-subtle text-brand-ink ring-1 ring-brand-outline/60';
  }
  if (rank === BRONZE_RANK) {
    return 'bg-brand-gold-tint text-brand-gold-ink ring-1 ring-brand-gold-ink/30';
  }
  return 'text-brand-muted';
}

function getPodiumCardClass(rank: number): string {
  if (rank === 1) {
    return 'border-brand-accent/70 bg-brand-gold-tint/30';
  }
  if (rank === SILVER_RANK) {
    return 'border-brand-outline/60 bg-brand-surface-subtle/50';
  }
  return 'border-brand-gold-ink/30 bg-brand-surface-warm';
}

export function RankedCardGrid({
  ariaLabel,
  layout = 'pair',
  start,
  children,
}: {
  ariaLabel: string;
  layout?: 'pair' | 'podium';
  start?: number;
  children: React.ReactNode;
}) {
  return (
    <ol
      aria-label={ariaLabel}
      start={start}
      className={cn(
        'grid grid-cols-1 gap-3',
        layout === 'podium' ? 'md:grid-cols-3' : 'md:grid-cols-2',
      )}
    >
      {children}
    </ol>
  );
}

export function RankedCard({
  rank,
  emphasized = false,
  children,
}: {
  rank: number;
  emphasized?: boolean;
  children: React.ReactNode;
}) {
  return (
    <li
      className={cn(
        'flex min-w-0 flex-col gap-3 rounded-lg border p-3.5',
        emphasized
          ? getPodiumCardClass(rank)
          : 'border-brand-border bg-brand-surface',
      )}
    >
      {children}
    </li>
  );
}

export function RankedCardHeader({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-w-0 items-start justify-between gap-3">
      {children}
    </div>
  );
}

export function RankedCardMeta({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-2">{children}</div>
  );
}

export function RankedCardValue({
  emphasized = false,
  children,
}: {
  emphasized?: boolean;
  children: React.ReactNode;
}) {
  return (
    <MonoText
      className={cn(
        'shrink-0 text-right font-semibold tabular-nums text-brand-ink',
        emphasized ? 'text-2xl leading-none' : 'text-lg leading-none',
      )}
    >
      {children}
    </MonoText>
  );
}

export function RankedCardPairRow({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1.5">
      {children}
    </div>
  );
}

export function RankedPairConnector() {
  return (
    <span aria-hidden="true" className="shrink-0 text-brand-muted">
      ↔
    </span>
  );
}

export function RankLabelBadge({
  rank,
  ariaLabel,
  text,
  emphasized = false,
}: {
  rank: number;
  ariaLabel: string;
  text: string;
  emphasized?: boolean;
}) {
  if (emphasized) {
    return (
      <span
        aria-label={ariaLabel}
        className={cn(
          'inline-flex h-6 min-w-7 shrink-0 items-center justify-center rounded-sm px-1.5 font-mono text-xs font-semibold tabular-nums',
          getRankBadgeClass(rank),
        )}
      >
        {text}
      </span>
    );
  }

  return (
    <span
      aria-label={ariaLabel}
      className="w-8 shrink-0 font-mono text-xs font-medium tabular-nums text-brand-muted"
    >
      {text}
    </span>
  );
}

export function SplitRatioBar({
  primaryPercent,
  secondaryPercent,
  primaryLabel,
  secondaryLabel,
  primaryMuted = false,
  secondaryMuted = false,
  srSummary,
}: {
  primaryPercent: number;
  secondaryPercent: number;
  primaryLabel: React.ReactNode;
  secondaryLabel: React.ReactNode;
  primaryMuted?: boolean;
  secondaryMuted?: boolean;
  srSummary: string;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <div
        aria-hidden="true"
        className="flex h-2 w-full overflow-hidden rounded-full bg-brand-surface-subtle"
      >
        {primaryPercent > 0 ? (
          <span
            className="h-full w-[var(--split-bar-width)] bg-brand-accent transition-all duration-150 ease-state-change"
            style={
              { '--split-bar-width': `${primaryPercent}%` } as CSSProperties
            }
          />
        ) : null}
        {secondaryPercent > 0 ? (
          <span
            className="h-full w-[var(--split-bar-width)] bg-brand-ink/75 transition-all duration-150 ease-state-change"
            style={
              { '--split-bar-width': `${secondaryPercent}%` } as CSSProperties
            }
          />
        ) : null}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs tabular-nums">
        <span
          className={
            primaryMuted ? 'text-brand-muted' : 'font-medium text-brand-ink'
          }
        >
          <span
            aria-hidden="true"
            className="mr-1.5 inline-block size-2 rounded-full bg-brand-accent align-middle"
          />
          {primaryLabel}
        </span>
        <span
          className={
            secondaryMuted ? 'text-brand-muted' : 'font-medium text-brand-ink'
          }
        >
          {secondaryLabel}
          <span
            aria-hidden="true"
            className="ml-1.5 inline-block size-2 rounded-full bg-brand-ink/75 align-middle"
          />
        </span>
      </div>
      <span className="sr-only">{srSummary}</span>
    </div>
  );
}

export function SubsectionHeading({ children }: { children: React.ReactNode }) {
  return (
    <h3 className="font-display text-lg font-semibold text-brand-ink">
      {children}
    </h3>
  );
}

export function SubsectionHeader({ children }: { children: React.ReactNode }) {
  return <div className="flex flex-col gap-1">{children}</div>;
}

export function ScreenReaderOnly({ children }: { children: React.ReactNode }) {
  return <span className="sr-only">{children}</span>;
}

export function DecorativeText({ children }: { children: React.ReactNode }) {
  return <span aria-hidden="true">{children}</span>;
}

export function RankedMetaBadge({ children }: { children: React.ReactNode }) {
  return (
    <GoldgettersBadge tone="subtle" className="font-mono tabular-nums">
      {children}
    </GoldgettersBadge>
  );
}
