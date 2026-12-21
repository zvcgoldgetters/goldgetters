import React from 'react';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

type GoldgettersBadgeProps = React.ComponentProps<typeof Badge> & {
  tone?: 'gold' | 'primary' | 'subtle' | 'neutral';
};

const toneClasses = {
  gold: 'bg-brand-gold-tint text-brand-gold-tint-foreground',
  primary: 'bg-primary text-primary-foreground',
  subtle: 'border border-border bg-brand-surface-subtle text-brand-copy',
  neutral: 'bg-brand-surface-subtle text-brand-ink',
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
