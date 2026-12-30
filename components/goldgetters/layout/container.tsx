import React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/components/ui/utils';

const goldgettersContainerVariants = cva('mx-auto w-full', {
  variants: {
    width: {
      default: 'max-w-6xl',
      editorial: 'max-w-5xl',
      article: 'max-w-4xl',
      full: 'max-w-none',
    },
    inset: { default: 'px-5 sm:px-8', header: 'px-4 sm:px-8' },
    spacing: {
      none: '',
      sm: 'py-10 lg:py-12',
      md: 'py-16 lg:py-24',
      lg: 'py-20 lg:py-24',
    },
  },
  defaultVariants: { width: 'default', inset: 'default', spacing: 'none' },
});

interface GoldgettersContainerProps
  extends
    React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof goldgettersContainerVariants> {}

export function GoldgettersContainer({
  className,
  width,
  inset,
  spacing,
  ...props
}: GoldgettersContainerProps) {
  return (
    <div
      className={cn(
        goldgettersContainerVariants({ width, inset, spacing }),
        className,
      )}
      {...props}
    />
  );
}
