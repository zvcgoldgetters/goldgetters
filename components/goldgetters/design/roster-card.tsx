import type { HTMLAttributes, ReactNode } from 'react';
import Link from 'next/link';
import { cn } from '@/components/ui/utils';
import { TableCell, TableHead, TableRow } from '@/components/ui/table';
import { MediaFrame, type MediaFrameVariant } from './media-frame';

export function RosterCardPlayerLink({
  href,
  stretched = false,
  children,
}: {
  href: string;
  stretched?: boolean;
  children: ReactNode;
}) {
  return (
    <Link
      href={href}
      className={cn(
        'rounded-sm text-inherit underline-offset-4 transition-colors duration-150 ease-state-change hover:text-brand-gold-ink hover:underline motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary',
        stretched && 'after:absolute after:inset-0 after:content-[""]',
      )}
    >
      {children}
    </Link>
  );
}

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
    <div className="flex items-start justify-between gap-3">{children}</div>
  );
}

export function RosterCardIdentity({ children }: { children: ReactNode }) {
  return <div className="min-w-0 space-y-1">{children}</div>;
}

export function RosterCardTitleRow({ children }: { children: ReactNode }) {
  return <div className="flex flex-wrap items-center gap-2">{children}</div>;
}

export function RosterCardPlayerName({
  className,
  children,
  ...props
}: HTMLAttributes<HTMLHeadingElement>) {
  return (
    <h3 className={cn('min-w-0 max-w-full break-words', className)} {...props}>
      {children}
    </h3>
  );
}

export function RosterCardMetaRow({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0">
      {children}
    </div>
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

export function TeamHeroAsideSlot({
  constrained = false,
  single = false,
  children,
}: {
  constrained?: boolean;
  single?: boolean;
  children: ReactNode;
}) {
  if (!constrained) {
    return <>{children}</>;
  }
  return (
    <div className={single ? 'w-full max-w-sm' : 'w-full max-w-md'}>
      {children}
    </div>
  );
}

export function TeamHeroMediaBand({
  single,
  children,
}: {
  single: boolean;
  children: ReactNode;
}) {
  return (
    <div
      className={
        single
          ? 'grid grid-cols-1 place-items-center gap-4 bg-brand-surface-subtle px-5 py-6 sm:px-6 lg:h-72'
          : 'grid grid-cols-2 place-items-center gap-4 bg-brand-surface-subtle px-5 py-6 sm:px-6 lg:h-72'
      }
    >
      {children}
    </div>
  );
}

export function TeamHeroMediaItem({ children }: { children: ReactNode }) {
  return (
    <div className="flex w-full min-w-0 flex-col items-center gap-2">
      {children}
    </div>
  );
}

export function ReservePlayerCell({ children }: { children: ReactNode }) {
  return (
    <TableCell className="whitespace-normal [overflow-wrap:anywhere]">
      {children}
    </TableCell>
  );
}

export function ReservePlayerRow({ children }: { children: ReactNode }) {
  return <TableRow className="relative">{children}</TableRow>;
}

export function ReserveMobilePosition({ children }: { children: ReactNode }) {
  return (
    <span className="block text-[0.98rem] leading-6 text-brand-muted sm:hidden">
      {children}
    </span>
  );
}

export function ReserveDesktopPositionHead({
  children,
}: {
  children: ReactNode;
}) {
  return <TableHead className="hidden sm:table-cell">{children}</TableHead>;
}

export function ReserveDesktopPositionCell({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <TableCell className="hidden whitespace-normal sm:table-cell">
      {children}
    </TableCell>
  );
}

export function ReserveTenureCell({ children }: { children: ReactNode }) {
  return (
    <TableCell className="w-24 whitespace-normal sm:w-auto">
      {children}
    </TableCell>
  );
}
