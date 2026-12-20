import Image from 'next/image';
import { cn } from '@/lib/utils';

type MediaSpotlightVariant = 'spotlight' | 'card' | 'portrait';

type MediaSpotlightProps = {
  image: { src: string; alt: string } | null;
  fallbackLabel: string;
  sizes?: string;
  preload?: boolean;
  variant?: MediaSpotlightVariant;
  className?: string;
};

const containerVariants: Record<MediaSpotlightVariant, string> = {
  spotlight: 'min-h-64 md:min-h-[20rem] lg:min-h-full',
  card: 'aspect-video w-full',
  portrait: 'aspect-[4/5] w-full',
};

const fallbackTextVariants: Record<MediaSpotlightVariant, string> = {
  spotlight: 'text-4xl',
  card: 'text-lg',
  portrait: 'text-lg',
};

export function MediaSpotlight({
  image,
  fallbackLabel,
  sizes = '(max-width: 768px) 100vw, 55vw',
  preload = false,
  variant = 'spotlight',
  className,
}: MediaSpotlightProps) {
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
          className="absolute inset-0 z-0 size-full object-cover"
          fill
          preload={preload}
          sizes={sizes}
          src={image.src}
          unoptimized
        />
      ) : (
        <span
          aria-hidden="true"
          className={cn(
            'font-display font-semibold tracking-wider text-brand-muted',
            fallbackTextVariants[variant],
          )}
        >
          {fallbackLabel}
        </span>
      )}
    </div>
  );
}

export function GoldgettersAccentRule({ className }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={cn('h-1 w-16 rounded-full bg-brand-accent', className)}
    />
  );
}
