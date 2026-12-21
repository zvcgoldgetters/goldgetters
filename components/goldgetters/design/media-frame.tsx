import React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const mediaFrameVariants = cva(
  'relative overflow-hidden bg-brand-surface-subtle',
  {
    variants: {
      variant: {
        featured: 'h-full min-h-64 w-full',
        video: 'aspect-video w-full',
        venue: 'h-48 w-full',
        teamHero: 'h-72 w-full',
        portrait: 'h-56 w-full',
        crest:
          'size-16 shrink-0 rounded-lg border border-brand-border bg-brand-surface p-3',
        crestSmall:
          'size-6 shrink-0 rounded-sm border border-brand-border bg-brand-surface-subtle',
        avatar:
          'size-8 shrink-0 rounded-full border border-brand-border bg-brand-surface-subtle',
        thumbnail:
          'aspect-[4/3] w-full rounded-lg border border-brand-border bg-brand-surface-subtle',
      },
      rounded: {
        none: '',
        lg: 'rounded-lg',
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
      featured: 'object-cover',
      video: 'object-cover',
      venue: 'object-cover',
      teamHero: 'object-cover',
      portrait: 'object-cover object-top',
      crest: 'object-contain',
      crestSmall: 'object-contain p-0.5',
      avatar: 'object-cover object-top',
      thumbnail: 'object-cover',
    },
  },
  defaultVariants: {
    variant: 'video',
  },
});

const fallbackTextVariants = cva(
  'flex h-full w-full items-center justify-center font-display font-semibold uppercase tracking-wide text-brand-copy',
  {
    variants: {
      variant: {
        featured: 'text-2xl',
        video: 'text-lg',
        venue: 'text-lg',
        teamHero: 'text-2xl',
        portrait: 'text-xl',
        crest: 'text-sm',
        crestSmall: 'text-[10px] leading-none',
        avatar: 'text-xs',
        thumbnail: 'text-sm',
      },
    },
    defaultVariants: {
      variant: 'video',
    },
  },
);

export type MediaFrameProps = React.HTMLAttributes<HTMLDivElement> &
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
          className={fallbackTextVariants({ variant })}
        >
          <span>{fallbackLabel ?? ''}</span>
        </div>
      )}
    </div>
  );
}
