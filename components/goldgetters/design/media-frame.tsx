import type { CSSProperties } from 'react';
import Image from 'next/image';
import { cn } from '@/components/ui/utils';

const DEFAULT_FOCAL_COORDINATE = 50;

export type MediaFrameVariant =
  | 'featured'
  | 'video'
  | 'venue'
  | 'venueHero'
  | 'teamHero'
  | 'portrait'
  | 'crest'
  | 'crestSmall'
  | 'crestAvatar'
  | 'avatar'
  | 'thumbnail'
  | 'square';

type MediaFrameProps = {
  image: {
    src: string;
    alt: string;
    focalX?: number | null;
    focalY?: number | null;
  } | null;
  fallbackLabel?: string;
  variant?: MediaFrameVariant;
  rounded?: 'none' | 'xl';
  fit?: 'default' | 'container';
  sizes?: string;
  preload?: boolean;
  className?: string;
};
const containerVariants: Record<MediaFrameVariant, string> = {
  featured: 'min-h-64 h-full w-full',
  video: 'aspect-video w-full',
  venue: 'h-48 w-full',
  venueHero: 'aspect-[16/9] w-full',
  teamHero: 'h-72 w-full',
  portrait: 'h-56 w-full',
  crest: 'size-16 shrink-0',
  crestSmall: 'size-6 shrink-0',
  crestAvatar: 'size-8 shrink-0',
  avatar:
    'size-8 shrink-0 rounded-full border border-brand-border bg-brand-surface-subtle',
  thumbnail:
    'aspect-[4/3] w-full rounded-lg border border-brand-border bg-brand-surface-subtle',
  square: 'aspect-square w-full max-w-44 rounded-lg',
};

const imageVariants: Record<MediaFrameVariant, string> = {
  featured: 'object-cover',
  video: 'object-cover',
  venue: 'object-cover',
  venueHero: 'object-cover',
  teamHero: 'object-cover',
  portrait: 'object-cover object-top',
  crest: 'object-contain',
  crestSmall: 'object-contain',
  crestAvatar: 'object-contain',
  avatar: 'object-cover object-top',
  thumbnail: 'object-cover',
  square: 'object-contain',
};

const fallbackVariants: Record<MediaFrameVariant, string> = {
  featured: 'size-16 text-xl',
  video: 'size-16 text-xl',
  venue: 'size-16 text-xl',
  venueHero: 'size-16 text-xl',
  teamHero: 'size-16 text-xl',
  portrait: 'size-16 text-xl',
  crest: 'size-14 text-lg',
  crestSmall: 'size-full rounded-sm text-xs',
  crestAvatar: 'size-full text-xs',
  avatar: 'size-full text-xs',
  thumbnail: 'size-14 text-lg',
  square: 'size-14 text-lg',
};

const defaultSizes: Record<MediaFrameVariant, string> = {
  featured: '(max-width: 768px) 100vw, 55vw',
  video: '100vw',
  venue: '(max-width: 640px) 100vw, 50vw',
  venueHero: '(max-width: 1024px) 100vw, 60vw',
  teamHero: '(max-width: 1024px) 100vw, 65vw',
  portrait: '(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 25vw',
  crest: '64px',
  crestSmall: '24px',
  crestAvatar: '32px',
  avatar: '32px',
  thumbnail: '(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw',
  square: '140px',
};

export function MediaFrame({
  image,
  fallbackLabel,
  variant = 'video',
  rounded = 'none',
  fit = 'default',
  sizes,
  preload = false,
  className,
}: MediaFrameProps) {
  return (
    <div
      className={cn(
        'relative isolate flex items-center justify-center overflow-hidden',
        !['crest', 'crestSmall', 'crestAvatar', 'square'].includes(variant) &&
          'bg-brand-surface-subtle',
        containerVariants[variant],
        fit === 'container' && 'size-full',
        rounded === 'xl' && 'rounded-[20px] border border-brand-border',
        className,
      )}
    >
      {image && (
        <Image
          alt={image.alt}
          className={cn(
            'absolute inset-0 z-0 size-full',
            imageVariants[variant],
            (typeof image.focalX === 'number' ||
              typeof image.focalY === 'number') &&
              'object-[position:var(--media-focal)]',
          )}
          fetchPriority={preload ? 'high' : undefined}
          fill
          loading={preload ? 'eager' : 'lazy'}
          preload={preload}
          sizes={sizes ?? defaultSizes[variant]}
          src={image.src}
          style={
            typeof image.focalX === 'number' || typeof image.focalY === 'number'
              ? ({
                  '--media-focal': `${image.focalX ?? DEFAULT_FOCAL_COORDINATE}% ${image.focalY ?? DEFAULT_FOCAL_COORDINATE}%`,
                } as CSSProperties)
              : undefined
          }
          unoptimized
        />
      )}
      {!image && fallbackLabel && (
        <span
          aria-hidden="true"
          className={cn(
            'z-10 flex items-center justify-center rounded-full border border-brand-border bg-brand-surface font-display tracking-wider text-brand-copy',
            fallbackVariants[variant],
          )}
        >
          {fallbackLabel}
        </span>
      )}
    </div>
  );
}
