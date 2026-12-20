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
        warm: 'bg-brand-surface-warm',
        subtle: 'bg-brand-surface-subtle',
        elevated: 'bg-card shadow-showcase',
        contact: 'bg-brand-surface-warm',
        featured:
          'gap-0 rounded-[20px] border-brand-border bg-brand-surface-warm py-0 shadow-sm transition-colors duration-150 ease-out hover:border-brand-outline motion-reduce:transition-none',
        outlined:
          'h-full gap-0 rounded-[20px] border-brand-border bg-brand-surface py-0 transition-colors duration-150 ease-out hover:border-brand-outline motion-reduce:transition-none',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  },
);

const goldgettersCardHeaderVariants = cva('gap-4 px-5 pt-5 sm:px-6 sm:pt-6', {
  variants: {
    fill: {
      false: '',
      true: 'h-full',
    },
  },
  defaultVariants: {
    fill: false,
  },
});

const goldgettersCardContentVariants = cva('px-5 pb-5 pt-6 sm:px-6 sm:pb-6', {
  variants: {
    spacing: {
      default: '',
      compact: 'px-4 py-4 sm:px-5 sm:py-5',
      featured:
        'flex h-full flex-col justify-center gap-5 px-5 py-5 sm:px-6 sm:py-8 lg:py-10',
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

type GoldgettersCardHeaderProps = React.ComponentProps<typeof CardHeader> &
  VariantProps<typeof goldgettersCardHeaderVariants>;

export function GoldgettersCardHeader({
  className,
  fill,
  ...props
}: GoldgettersCardHeaderProps) {
  return (
    <CardHeader
      className={cn(goldgettersCardHeaderVariants({ fill }), className)}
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
