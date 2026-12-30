import type { ReactNode } from 'react';
import Link from 'next/link';
import { cn } from '@/components/ui/utils';

export function ContentGrid({
  single = false,
  children,
}: {
  single?: boolean;
  children: ReactNode;
}) {
  return (
    <div
      className={cn(
        'grid grid-cols-1 gap-5',
        single ? 'md:max-w-xl' : 'md:grid-cols-3',
      )}
    >
      {children}
    </div>
  );
}

export function ContentCardLink({
  href,
  children,
}: {
  href: string;
  children: ReactNode;
}) {
  return (
    <Link
      href={href}
      className="block h-full rounded-2xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
    >
      {children}
    </Link>
  );
}

export function ContentCardBody({ children }: { children: ReactNode }) {
  return <div className="flex flex-col gap-2 p-4 sm:p-5">{children}</div>;
}

export function ContentExcerpt({ children }: { children: ReactNode }) {
  return (
    <p className="line-clamp-2 text-sm leading-6 text-brand-copy">{children}</p>
  );
}

export function ContentMetaRow({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-brand-muted">
      {children}
    </div>
  );
}
