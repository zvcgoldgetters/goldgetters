import React from 'react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

type GoldgettersButtonProps = Omit<
  React.ComponentProps<typeof Button>,
  'variant'
> & {
  tone?: 'primary' | 'control' | 'secondary';
};

const goldgettersButtonToneClasses = {
  primary: [
    'inline-flex min-h-10 items-center justify-center rounded-lg',
    'bg-brand-ink px-4 py-2 text-sm font-medium text-brand-surface dark:bg-brand-accent dark:text-brand-accent-foreground',
    'transition-colors duration-150 ease-out hover:bg-brand-ink/90 dark:hover:bg-brand-accent/90 motion-reduce:transition-none',
    'disabled:opacity-50',
    'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary',
  ].join(' '),
  control: [
    'inline-flex min-h-10 items-center justify-center rounded-lg',
    'border border-brand-border bg-brand-surface px-4 py-2 text-sm font-medium text-brand-ink',
    'transition-colors duration-150 ease-out hover:border-brand-outline hover:bg-brand-surface-subtle motion-reduce:transition-none',
    'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary',
  ].join(' '),
  secondary: [
    'inline-flex min-h-10 items-center justify-center gap-2 rounded-lg border border-brand-border bg-brand-surface px-6 py-2 text-sm font-normal text-brand-ink',
    'transition-colors duration-150 ease-out hover:bg-brand-surface-subtle motion-reduce:transition-none',
    'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary',
  ].join(' '),
};

export function GoldgettersButton({
  className,
  tone = 'primary',
  ...props
}: GoldgettersButtonProps) {
  return (
    <Button
      variant={tone === 'primary' ? 'default' : 'outline'}
      className={cn(goldgettersButtonToneClasses[tone], className)}
      {...props}
    />
  );
}
