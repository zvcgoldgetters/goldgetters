import React from 'react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

type GoldgettersButtonProps = Omit<
  React.ComponentProps<typeof Button>,
  'variant'
> & {
  tone?: 'primary' | 'control';
};

const goldgettersButtonToneClasses = {
  primary: [
    'inline-flex min-h-10 items-center justify-center rounded-lg',
    'bg-brand-ink px-4 py-2 text-sm font-medium text-brand-surface',
    'transition-colors duration-150 ease-out hover:bg-brand-ink/90 motion-reduce:transition-none',
    'disabled:opacity-50',
    'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary',
  ].join(' '),
  control: [
    'inline-flex min-h-10 items-center justify-center rounded-lg',
    'border border-brand-border bg-brand-surface px-4 py-2 text-sm font-medium text-brand-ink',
    'transition-colors duration-150 ease-out hover:border-brand-outline hover:bg-brand-surface-subtle motion-reduce:transition-none',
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
      variant={tone === 'control' ? 'outline' : 'default'}
      className={cn(goldgettersButtonToneClasses[tone], className)}
      {...props}
    />
  );
}
