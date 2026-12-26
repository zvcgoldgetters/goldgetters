import type React from 'react';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

type GoldgettersBadgeProps = React.ComponentProps<typeof Badge> & {
  tone?:
    'gold' | 'primary' | 'subtle' | 'neutral' | 'success' | 'danger' | 'muted';
};

const toneClasses = {
  gold: 'bg-brand-gold-tint text-brand-gold-tint-foreground',
  primary: 'bg-primary text-primary-foreground',
  subtle: 'border border-border bg-brand-surface-subtle text-brand-copy',
  neutral: 'bg-brand-surface-subtle text-brand-ink',
  success: 'bg-brand-success text-brand-success-foreground',
  danger: 'bg-destructive text-destructive-foreground',
  muted: 'bg-brand-surface-subtle text-brand-copy',
};

export function GoldgettersBadge({
  className,
  tone = 'gold',
  ...props
}: GoldgettersBadgeProps) {
  return (
    <Badge
      className={cn(
        'rounded-full px-3 py-1 text-xs font-medium tracking-[0.02em]',
        toneClasses[tone],
        className,
      )}
      {...props}
    />
  );
}

type MatchOutcome = 'W' | 'G' | 'V';

function getOutcomeLabel(outcome: MatchOutcome): string {
  switch (outcome) {
    case 'W':
      return 'Winst';
    case 'G':
      return 'Gelijkspel';
    case 'V':
      return 'Verlies';
  }
}

function getOutcomeClass(outcome: MatchOutcome): string {
  switch (outcome) {
    case 'W':
      return 'bg-brand-success text-brand-success-foreground';
    case 'G':
      return 'bg-brand-gold-tint text-brand-gold-tint-foreground';
    case 'V':
      return 'bg-destructive text-destructive-foreground';
  }
}

export function MatchResultBadge({ outcome }: { outcome: MatchOutcome }) {
  return (
    <span
      className={cn(
        'inline-flex size-6 shrink-0 items-center justify-center rounded-sm font-mono text-xs font-semibold leading-none',
        getOutcomeClass(outcome),
      )}
    >
      <span aria-hidden="true">{outcome}</span>
      <span className="sr-only">{getOutcomeLabel(outcome)}</span>
    </span>
  );
}
