import React from 'react';
import Link from 'next/link';
import { Slot } from '@radix-ui/react-slot';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/components/ui/utils';

export const displayTitleVariants = cva(
  'max-w-full break-words font-display text-brand-ink',
  {
    variants: {
      size: {
        hero: 'text-[2rem] font-bold leading-[2.25rem] tracking-[-0.03em] sm:text-[4rem] sm:leading-[4.25rem] sm:tracking-[-0.035em]',
        panel: 'text-[1.25rem] font-semibold leading-7 tracking-[-0.015em]',
        detail: 'text-base font-semibold leading-6 tracking-[-0.005em]',
        intro:
          'text-[1.75rem] font-bold leading-[2.125rem] tracking-[-0.02em] sm:text-[2.5rem] sm:leading-[2.875rem] sm:tracking-[-0.03em]',
        callout:
          'text-[1.75rem] font-semibold leading-[2.125rem] tracking-[-0.02em]',
      },
      tone: {
        default: '',
        link: 'text-inherit no-underline transition-colors duration-150 ease-state-change hover:text-brand-ink motion-reduce:transition-none focus-visible:rounded-sm focus-visible:outline-2 focus-visible:outline-ring',
      },
    },
    defaultVariants: {
      size: 'panel',
      tone: 'default',
    },
  },
);

type DisplayTitleProps = React.HTMLAttributes<HTMLElement> &
  VariantProps<typeof displayTitleVariants> & {
    asChild?: boolean;
  };

export function DisplayTitle({
  className,
  size,
  tone,
  asChild = false,
  ...props
}: DisplayTitleProps) {
  const Comp = asChild ? Slot : 'h2';
  return (
    <Comp
      className={cn(displayTitleVariants({ size, tone }), className)}
      {...props}
    />
  );
}

export const bodyTextVariants = cva('', {
  variants: {
    size: {
      base: 'text-base leading-7',
      large: 'text-lg leading-8',
      detail: 'text-[0.98rem] leading-7',
      compact: 'text-sm leading-6',
    },
    tone: {
      default: 'text-brand-copy',
      muted: 'text-brand-muted',
    },
    measure: {
      default: '',
      prose: 'max-w-prose',
    },
    clamp: {
      none: '',
      two: 'line-clamp-2',
    },
  },
  defaultVariants: {
    size: 'large',
    tone: 'default',
    measure: 'default',
    clamp: 'none',
  },
});

type BodyTextProps = React.HTMLAttributes<HTMLParagraphElement> &
  VariantProps<typeof bodyTextVariants>;

export function BodyText({
  className,
  size,
  tone,
  measure,
  clamp,
  ...props
}: BodyTextProps) {
  return (
    <p
      className={cn(
        bodyTextVariants({ size, tone, measure, clamp }),
        className,
      )}
      {...props}
    />
  );
}

export const textLinkVariants = cva(
  'transition-[color,opacity] duration-150 ease-state-change hover:opacity-80 motion-reduce:transition-none',
  {
    variants: {
      variant: {
        footer: 'font-medium text-brand-copy hover:text-brand-ink',
        nav: 'rounded-lg px-2.5 py-2 text-sm font-normal tracking-[0.01em] text-brand-control-foreground hover:bg-brand-hover hover:text-brand-ink sm:px-3.5 sm:py-2',
      },
    },
    defaultVariants: {
      variant: 'nav',
    },
  },
);

export function Wordmark({
  className,
  ...props
}: React.HTMLAttributes<HTMLSpanElement>) {
  return (
    <span
      className={cn(
        'min-w-0 text-gold max-w-[58vw] truncate font-display text-base font-bold tracking-[-0.02em] sm:max-w-none sm:text-xl',
        className,
      )}
      {...props}
    />
  );
}

export function SectionLabel({
  className,
  ...props
}: React.HTMLAttributes<HTMLParagraphElement>) {
  return (
    <p
      className={cn(
        'max-w-full break-words text-xs font-normal tracking-[0.02em] text-brand-gold-ink sm:text-sm',
        className,
      )}
      {...props}
    />
  );
}

export function MonoText({
  className,
  tone = 'default',
  size = 'default',
  ...props
}: React.HTMLAttributes<HTMLSpanElement> & {
  tone?: 'default' | 'muted';
  size?: 'default' | 'compact';
}) {
  return (
    <span
      className={cn(
        'font-mono font-medium leading-5 tabular-nums',
        size === 'compact' ? 'text-xs' : 'text-sm',
        tone === 'muted' ? 'text-brand-muted' : 'text-brand-copy',
        className,
      )}
      {...props}
    />
  );
}

export function StatusText({
  visuallyHidden = false,
  ...props
}: React.HTMLAttributes<HTMLParagraphElement> & { visuallyHidden?: boolean }) {
  return (
    <p
      className={
        visuallyHidden
          ? 'sr-only'
          : 'min-h-5 text-sm leading-5 text-brand-muted sm:min-w-60'
      }
      {...props}
    />
  );
}

export function GoldgettersTeamText({
  isGoldgetters,
  children,
}: {
  isGoldgetters: boolean;
  children: React.ReactNode;
}) {
  return (
    <span
      className={cn(
        'font-display text-sm font-semibold sm:text-base',
        isGoldgetters ? 'text-brand-gold-ink' : 'text-brand-ink',
      )}
    >
      {children}
    </span>
  );
}

type ActionLinkProps = React.ComponentProps<'a'> & {
  asChild?: boolean;
};

export const inlineActionLinkClassName =
  'inline-flex items-center gap-1 text-sm text-brand-ink transition-colors duration-150 ease-state-change hover:text-brand-gold-ink motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary';

export function InlineActionLink({
  className,
  asChild = false,
  ...props
}: ActionLinkProps) {
  const Comp = asChild ? Slot : 'a';
  return (
    <Comp className={cn(inlineActionLinkClassName, className)} {...props} />
  );
}

export const backLinkClassName =
  'inline-flex items-center gap-1.5 text-sm text-brand-copy transition-colors duration-150 ease-state-change hover:text-brand-ink motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary';

export function BackLink({
  className,
  asChild = false,
  ...props
}: ActionLinkProps) {
  const Comp = asChild ? Slot : 'a';
  return <Comp className={cn(backLinkClassName, className)} {...props} />;
}

export const editorialLinkClassName =
  'text-brand-ink underline underline-offset-4 transition-colors duration-150 ease-state-change hover:text-brand-gold-ink motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary';

export function EditorialLink({
  className,
  asChild = false,
  wrapAnywhere = false,
  ...props
}: ActionLinkProps & { wrapAnywhere?: boolean }) {
  const Comp = asChild ? Slot : 'a';
  return (
    <Comp
      className={cn(
        editorialLinkClassName,
        wrapAnywhere && 'wrap-anywhere',
        className,
      )}
      {...props}
    />
  );
}

export function MatchOpponentLink({
  href,
  children,
}: {
  href: string;
  children: React.ReactNode;
}) {
  return (
    <Link
      href={href}
      className="rounded-sm underline decoration-current/35 underline-offset-4 transition-colors duration-150 ease-state-change hover:text-brand-gold-ink hover:decoration-current motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
    >
      {children}
    </Link>
  );
}

export function EditorialBlockquote({
  className,
  ...props
}: React.HTMLAttributes<HTMLQuoteElement>) {
  return (
    <blockquote
      className={cn(
        'flex flex-col gap-1 border-l-2 border-gold py-1 pl-6 text-brand-copy',
        className,
      )}
      {...props}
    />
  );
}

export function EditorialList({
  ordered = false,
  className,
  ...props
}: React.HTMLAttributes<HTMLUListElement | HTMLOListElement> & {
  ordered?: boolean;
}) {
  if (ordered) {
    return (
      <ol
        className={cn(
          'list-decimal space-y-2 pl-5 text-base leading-7 text-brand-copy',
          className,
        )}
        {...props}
      />
    );
  }
  return (
    <ul
      className={cn(
        'list-disc space-y-2 pl-5 text-base leading-7 text-brand-copy',
        className,
      )}
      {...props}
    />
  );
}

export function EditorialDivider({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn('border-t border-brand-border pt-6', className)}
      {...props}
    />
  );
}
