import React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { cn } from '@/lib/utils';

const goldgettersCardVariants = cva(
  'relative overflow-hidden rounded-2xl border border-border transition-colors duration-150 ease-out',
  {
    variants: {
      variant: {
        default: 'bg-card',
        warm: 'rounded-[20px] border-brand-border bg-brand-surface-warm shadow-sm',
        subtle: 'bg-brand-surface-subtle',
        elevated: 'bg-card shadow-showcase',
        contact: 'bg-brand-surface-warm',
        outlined:
          'h-full gap-0 py-0 rounded-[20px] border-brand-border bg-brand-surface hover:border-brand-outline',
        flush:
          'h-full gap-0 py-0 rounded-2xl border-brand-border bg-brand-surface',
        flushWarm:
          'h-full gap-0 py-0 rounded-[20px] border-brand-border bg-brand-surface-warm shadow-sm',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  },
);

const goldgettersCardHeaderVariants = cva('gap-4 px-5 pt-5 sm:px-6 sm:pt-6');

const goldgettersCardContentVariants = cva('px-5 pb-5 pt-6 sm:px-6 sm:pb-6', {
  variants: {
    spacing: {
      default: '',
      compact: 'px-4 py-4 sm:px-5 sm:py-5',
    },
  },
  defaultVariants: {
    spacing: 'default',
  },
});

type GoldgettersCardProps = React.ComponentProps<typeof Card> &
  VariantProps<typeof goldgettersCardVariants>;

export function GoldgettersCard({
  className,
  variant,
  ...props
}: GoldgettersCardProps) {
  return (
    <Card
      className={cn(goldgettersCardVariants({ variant }), className)}
      {...props}
    />
  );
}

export function GoldgettersCardHeader({
  className,
  ...props
}: React.ComponentProps<typeof CardHeader>) {
  return (
    <CardHeader
      className={cn(goldgettersCardHeaderVariants(), className)}
      {...props}
    />
  );
}

type GoldgettersCardContentProps = React.ComponentProps<typeof CardContent> &
  VariantProps<typeof goldgettersCardContentVariants>;

export function GoldgettersCardContent({
  className,
  spacing,
  ...props
}: GoldgettersCardContentProps) {
  return (
    <CardContent
      className={cn(goldgettersCardContentVariants({ spacing }), className)}
      {...props}
    />
  );
}

export function GoldgettersCardFooter({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        'mt-auto flex flex-wrap items-center justify-between gap-3 border-t border-brand-border pt-4',
        className,
      )}
      {...props}
    />
  );
}

export function GoldgettersCardBody({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn('flex h-full flex-1 flex-col gap-4 p-6', className)}
      {...props}
    />
  );
}
