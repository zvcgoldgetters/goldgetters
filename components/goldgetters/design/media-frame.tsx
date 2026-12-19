import React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const mediaFrameVariants = cva(
  'relative overflow-hidden bg-brand-surface-subtle',
  {
    variants: {
      variant: {
        video: 'aspect-video w-full',
        crestSmall:
          'size-6 shrink-0 rounded-sm border border-brand-border bg-brand-surface-subtle',
      },
      rounded: {
        none: '',
        xl: 'rounded-[20px] border border-brand-border',
      },
    },
    defaultVariants: {
      variant: 'video',
      rounded: 'none',
    },
  },
);

const mediaImageVariants = cva('h-full w-full', {
  variants: {
    variant: {
      video: 'object-cover',
      crestSmall: 'object-contain p-0.5',
    },
  },
  defaultVariants: {
    variant: 'video',
  },
});

type MediaFrameProps = React.HTMLAttributes<HTMLDivElement> &
  VariantProps<typeof mediaFrameVariants> & {
    src?: string | null;
    alt: string;
    fallbackLabel?: string;
    loading?: 'eager' | 'lazy';
  };

export function MediaFrame({
  className,
  variant = 'video',
  rounded = 'none',
  src,
  alt,
  fallbackLabel,
  loading = 'lazy',
  ...props
}: MediaFrameProps) {
  return (
    <div
      className={cn(mediaFrameVariants({ variant, rounded }), className)}
      {...props}
    >
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={src}
          alt={alt}
          loading={loading}
          className={mediaImageVariants({ variant })}
        />
      ) : (
        <div
          aria-hidden={fallbackLabel ? undefined : true}
          className="flex h-full w-full items-center justify-center font-display text-xs font-semibold uppercase text-brand-copy"
        >
          <span>{fallbackLabel ?? ''}</span>
        </div>
      )}
    </div>
  );
}
