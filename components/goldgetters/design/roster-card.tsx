import type { ReactNode } from 'react';
import { MediaFrame, type MediaFrameVariant } from './media-frame';

export function RosterPortraitFrame({
  fallbackLabel,
  image,
  sizes,
  variant = 'portrait',
}: {
  fallbackLabel: string;
  image: {
    src: string;
    alt: string;
    focalX?: number | null;
    focalY?: number | null;
  } | null;
  sizes: string;
  variant?: MediaFrameVariant;
}) {
  return (
    <MediaFrame
      className="h-40 sm:h-44"
      fallbackLabel={fallbackLabel}
      image={image}
      sizes={sizes}
      variant={variant}
    />
  );
}

export function RosterCardHeaderRow({ children }: { children: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3">{children}</div>
  );
}

export function RosterCardIdentity({ children }: { children: ReactNode }) {
  return <div className="min-w-0 space-y-1">{children}</div>;
}

export function RosterCardTitleRow({ children }: { children: ReactNode }) {
  return <div className="flex flex-wrap items-center gap-2">{children}</div>;
}

export function RosterCardPlayerName({ children }: { children: ReactNode }) {
  return <h3 className="truncate">{children}</h3>;
}

export function RosterCardMetaRow({ children }: { children: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-2">{children}</div>
  );
}

export function RosterCardTenure({ children }: { children: ReactNode }) {
  return <span className="whitespace-nowrap">{children}</span>;
}

export function TenureProgressBar({
  label,
  max,
  value,
}: {
  label: string;
  max: number;
  value: number;
}) {
  return (
    <progress
      aria-label={label}
      className="progress-gold h-1.5 w-full overflow-hidden rounded-full bg-brand-surface-subtle"
      max={max}
      value={value}
    />
  );
}
