import React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/components/ui/utils';

const goldgettersStackVariants = cva('flex flex-col', {
  variants: {
    gap: {
      sm: 'gap-2',
      md: 'gap-3',
      lg: 'gap-6',
      xl: 'gap-8',
    },
    fill: {
      false: '',
      true: 'h-full',
    },
    maxWidth: {
      none: '',
      intro: 'max-w-3xl',
    },
  },
  defaultVariants: {
    gap: 'lg',
    fill: false,
    maxWidth: 'none',
  },
});

interface GoldgettersStackProps
  extends
    React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof goldgettersStackVariants> {}

export function GoldgettersStack({
  className,
  gap,
  fill,
  maxWidth,
  ...props
}: GoldgettersStackProps) {
  return (
    <div
      className={cn(
        goldgettersStackVariants({ gap, fill, maxWidth }),
        className,
      )}
      {...props}
    />
  );
}
