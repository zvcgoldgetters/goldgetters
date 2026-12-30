import React from 'react';
import Link from 'next/link';
import { cva, type VariantProps } from 'class-variance-authority';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { cn } from '@/components/ui/utils';

const goldgettersCardVariants = cva(
  'relative overflow-hidden rounded-2xl border border-border transition-colors duration-150 ease-state-change motion-reduce:transition-none',
  {
    variants: {
      variant: {
        default: 'bg-card',
        warm: 'rounded-[20px] border-brand-border bg-brand-surface-warm shadow-sm',
        subtle: 'bg-brand-surface-subtle',
        elevated: 'bg-card shadow-showcase',
        contact: 'bg-brand-surface-warm',
        featured:
          'gap-0 rounded-[20px] border-brand-border bg-brand-surface-warm py-0 shadow-sm hover:border-brand-outline',
        outlined:
          'h-full gap-0 rounded-[20px] border-brand-border bg-brand-surface py-0 hover:border-brand-outline',
        flush:
          'h-full gap-0 py-0 rounded-2xl border-brand-border bg-brand-surface',
        flushWarm:
          'h-full gap-0 py-0 rounded-[20px] border-brand-border bg-brand-surface-warm shadow-sm',
      },
      density: {
        default: '',
        compact: 'gap-3 py-0',
      },
      interactive: {
        false: '',
        true: 'hover:border-brand-outline',
      },
    },
    defaultVariants: {
      variant: 'default',
      density: 'default',
      interactive: false,
    },
  },
);

const goldgettersCardHeaderVariants = cva('gap-4 px-5 pt-5 sm:px-6 sm:pt-6', {
  variants: {
    fill: {
      false: '',
      true: 'h-full',
    },
    density: {
      default: '',
      compact: 'gap-1.5 px-4 pt-4 sm:px-4 sm:pt-4',
    },
  },
  defaultVariants: {
    fill: false,
    density: 'default',
  },
});

const goldgettersCardContentVariants = cva('px-5 pb-5 pt-6 sm:px-6 sm:pb-6', {
  variants: {
    spacing: {
      default: '',
      compact: 'px-4 pb-4 pt-0 sm:px-4 sm:pb-4 sm:pt-0',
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
  density,
  interactive,
  ...props
}: GoldgettersCardProps) {
  return (
    <Card
      className={cn(
        goldgettersCardVariants({ variant, density, interactive }),
        className,
      )}
      {...props}
    />
  );
}

type GoldgettersCardHeaderProps = React.ComponentProps<typeof CardHeader> &
  VariantProps<typeof goldgettersCardHeaderVariants>;

export function GoldgettersCardHeader({
  className,
  fill,
  density,
  ...props
}: GoldgettersCardHeaderProps) {
  return (
    <CardHeader
      className={cn(
        goldgettersCardHeaderVariants({ fill, density }),
        className,
      )}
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

export function MatchCardLink({
  href,
  ariaLabel,
  children,
}: {
  href: string;
  ariaLabel: string;
  children: React.ReactNode;
}) {
  return (
    <Link
      href={href}
      aria-label={ariaLabel}
      className="block rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
    >
      {children}
    </Link>
  );
}
