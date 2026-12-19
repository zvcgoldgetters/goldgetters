import React from 'react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

type GoldgettersButtonTone = 'brand' | 'primary' | 'secondary' | 'icon';

type GoldgettersButtonProps = Omit<
  React.ComponentProps<typeof Button>,
  'variant'
> & {
  tone?: GoldgettersButtonTone;
};

const toneClasses: Record<GoldgettersButtonTone, string> = {
  brand: [
    'rounded-full',
    'bg-brand-button text-brand-button-foreground [background-image:var(--brand-gradient)] [background-position:0%_50%] [background-size:180%] hover:bg-brand-button/90 hover:[background-position:100%_50%]',
    'shadow-brand',
    'transition-[transform,background-position,box-shadow] duration-200 ease-out',
    'hover:-translate-y-px motion-reduce:transition-none motion-reduce:hover:translate-y-0 motion-reduce:hover:[background-position:0%_50%]',
    'hover:shadow-brand-hover',
    'disabled:opacity-100',
    'focus-visible:outline-none',
    'focus-visible:ring-2 focus-visible:ring-brand-accent',
    'focus-visible:ring-offset-2 focus-visible:ring-offset-background',
  ].join(' '),
  primary:
    'inline-flex items-center justify-center gap-2 rounded-lg bg-primary px-6 py-2 text-sm font-normal text-primary-foreground shadow-none transition-colors duration-150 ease-out hover:bg-brand-copy dark:hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-40',
  secondary:
    'inline-flex items-center justify-center gap-2 rounded-lg border border-brand-border bg-brand-surface px-6 py-2 text-sm font-normal text-brand-ink shadow-none transition-colors duration-150 ease-out hover:bg-brand-surface-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-40',
  icon: 'inline-flex size-8 items-center justify-center rounded-lg border border-brand-border bg-brand-surface p-0 text-brand-ink shadow-none transition-colors duration-150 ease-out hover:bg-brand-surface-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-40',
};

export function GoldgettersButton({
  className,
  tone = 'brand',
  ...props
}: GoldgettersButtonProps) {
  return (
    <Button
      variant={tone === 'secondary' || tone === 'icon' ? 'outline' : 'default'}
      className={cn(toneClasses[tone], className)}
      {...props}
    />
  );
}
