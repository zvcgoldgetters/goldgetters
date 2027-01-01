import React from 'react';
import Link from 'next/link';
import { cva, type VariantProps } from 'class-variance-authority';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { cn } from '@/components/ui/utils';

const goldgettersCardVariants = cva(
  'relative shrink-0 gap-0 overflow-hidden rounded-2xl border-brand-border bg-card py-0 transition-colors duration-150 ease-state-change motion-reduce:transition-none [&>[data-slot=card-header]+[data-slot=card-content]]:pt-0',
  {
    variants: {
      variant: {
        default: '',
        warm: 'bg-brand-surface-warm',
      },
      interactive: {
        false: '',
        true: 'hover:border-brand-outline',
      },
    },
    defaultVariants: {
      variant: 'default',
      interactive: false,
    },
  },
);

type GoldgettersCardProps = React.ComponentProps<typeof Card> &
  VariantProps<typeof goldgettersCardVariants>;

export function GoldgettersCard({
  className,
  variant,
  interactive,
  ...props
}: GoldgettersCardProps) {
  return (
    <Card
      className={cn(
        goldgettersCardVariants({ variant, interactive }),
        className,
      )}
      {...props}
    />
  );
}

export function GoldgettersCardHeader({
  className,
  ...props
}: React.ComponentProps<typeof CardHeader>) {
  return (
    <CardHeader className={cn('gap-2 p-5 sm:p-6', className)} {...props} />
  );
}

export function GoldgettersCardContent({
  className,
  ...props
}: React.ComponentProps<typeof CardContent>) {
  return (
    <CardContent
      className={cn('flex flex-1 flex-col gap-4 p-5 sm:p-6', className)}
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

export function CardLink({
  href,
  ariaLabel,
  children,
}: {
  href: string;
  ariaLabel?: string;
  children: React.ReactNode;
}) {
  return (
    <Link
      href={href}
      aria-label={ariaLabel}
      className="block h-full rounded-2xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary [&>[data-slot=card]]:h-full"
    >
      {children}
    </Link>
  );
}
