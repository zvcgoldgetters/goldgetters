import React from 'react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

type GoldgettersButtonTone =
  'brand' | 'primary' | 'gold' | 'control' | 'secondary' | 'icon' | 'photo';

type GoldgettersButtonProps = Omit<
  React.ComponentProps<typeof Button>,
  'variant'
> & {
  tone?: GoldgettersButtonTone;
};

const toneClasses: Record<GoldgettersButtonTone, string> = {
  brand: [
    'rounded-full',
    'bg-brand-button text-brand-button-foreground [background-image:var(--brand-gradient)] [background-position:0%_50%] [background-size:180%] hover:bg-brand-button/90',
    'shadow-brand',
    'transition-[color,background-color,border-color,box-shadow] duration-150 ease-state-change motion-reduce:transition-none',
    'hover:shadow-brand-hover',
    'disabled:opacity-100',
    'focus-visible:outline-none',
    'focus-visible:ring-2 focus-visible:ring-brand-accent',
    'focus-visible:ring-offset-2 focus-visible:ring-offset-background',
  ].join(' '),
  primary:
    'inline-flex h-auto min-h-11 items-center justify-center gap-2 rounded-lg bg-primary px-6 py-2 text-sm font-normal text-primary-foreground shadow-none transition-[color,background-color,border-color,opacity] duration-150 ease-state-change hover:bg-brand-copy dark:hover:opacity-90 motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-50',
  gold: 'inline-flex h-auto min-h-11 items-center justify-center gap-2 rounded-lg bg-brand-accent px-6 py-2 text-sm font-semibold text-brand-accent-foreground shadow-none transition-[color,background-color,border-color,opacity] duration-150 ease-state-change hover:bg-brand-accent/90 motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-50',
  control:
    'inline-flex h-auto min-h-11 items-center justify-center rounded-lg border border-brand-border bg-brand-surface px-4 py-2 text-sm font-medium text-brand-ink transition-colors duration-150 ease-state-change hover:border-brand-outline hover:bg-brand-surface-subtle motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary',
  secondary:
    'inline-flex h-auto min-h-11 items-center justify-center gap-2 rounded-lg border border-brand-border bg-brand-surface px-6 py-2 text-sm font-normal text-brand-ink shadow-none transition-colors duration-150 ease-state-change hover:bg-brand-surface-subtle motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-40',
  icon: 'inline-flex size-11 items-center justify-center rounded-lg border border-brand-border bg-brand-surface p-0 text-brand-ink shadow-none transition-colors duration-150 ease-state-change hover:bg-brand-surface-subtle motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-40',
  photo:
    'group block h-auto w-full cursor-pointer overflow-hidden rounded-lg border border-brand-border bg-brand-surface-subtle p-0 text-left transition-colors duration-150 ease-state-change hover:border-brand-outline motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary',
};

export function GoldgettersButton({
  className,
  tone = 'primary',
  ...props
}: GoldgettersButtonProps) {
  return (
    <Button
      variant={
        tone === 'secondary' ||
        tone === 'icon' ||
        tone === 'control' ||
        tone === 'photo'
          ? 'outline'
          : 'default'
      }
      className={cn(toneClasses[tone], className)}
      {...props}
    />
  );
}
