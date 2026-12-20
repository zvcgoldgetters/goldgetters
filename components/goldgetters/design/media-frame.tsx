import Image from 'next/image';
import { cn } from '@/lib/utils';

export type MediaFrameVariant =
  'card' | 'portrait' | 'square' | 'crest' | 'avatar';

type MediaFrameProps = {
  image: { src: string; alt: string } | null;
  fallbackLabel: string;
  variant?: MediaFrameVariant;
  sizes?: string;
  preload?: boolean;
  className?: string;
};

const containerVariants: Record<MediaFrameVariant, string> = {
  card: 'aspect-[16/10] w-full rounded-t-2xl',
  portrait: 'aspect-[4/5] w-full rounded-t-2xl',
  square:
    'aspect-square w-full rounded-xl border border-brand-border bg-brand-surface',
  crest:
    'aspect-square w-full rounded-lg border border-brand-border bg-brand-surface',
  avatar: 'size-9 shrink-0 rounded-full border border-brand-border',
};

const imageVariants: Record<MediaFrameVariant, string> = {
  card: 'object-cover',
  portrait: 'object-cover object-top',
  square: 'object-contain p-3',
  crest: 'object-contain p-3',
  avatar: 'object-cover object-top',
};

const badgeVariants: Record<MediaFrameVariant, string> = {
  card: 'size-16 text-xl',
  portrait: 'size-16 text-xl',
  square: 'size-14 text-lg',
  crest: 'size-14 text-lg',
  avatar: 'size-full text-xs',
};

export function MediaFrame({
  image,
  fallbackLabel,
  variant = 'card',
  sizes = '(max-width: 768px) 100vw, 50vw',
  preload = false,
  className,
}: MediaFrameProps) {
  return (
    <div
      className={cn(
        'relative isolate flex items-center justify-center overflow-hidden bg-brand-surface-subtle',
        containerVariants[variant],
        className,
      )}
    >
      {image ? (
        <Image
          alt={image.alt}
          className={cn(
            'absolute inset-0 z-0 size-full',
            imageVariants[variant],
          )}
          fill
          preload={preload}
          sizes={sizes}
          src={image.src}
          unoptimized
        />
      ) : (
        <div
          aria-hidden="true"
          className={cn(
            'z-10 flex items-center justify-center rounded-full border border-brand-border bg-brand-surface font-display tracking-wider text-brand-copy',
            badgeVariants[variant],
          )}
        >
          {fallbackLabel}
        </div>
      )}
    </div>
  );
}
