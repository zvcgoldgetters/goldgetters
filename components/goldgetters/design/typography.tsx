import React from 'react';
import { Slot } from '@radix-ui/react-slot';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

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
  'transition-colors duration-150 ease-out hover:opacity-80',
  {
    variants: {
      variant: {
        footer: 'font-medium text-brand-copy hover:text-brand-ink',
        nav: 'rounded-lg px-2.5 py-2 text-sm font-normal tracking-[0.01em] text-brand-control-foreground transition-colors duration-150 ease-out hover:bg-brand-hover hover:text-brand-ink sm:px-3.5 sm:py-2',
      },
    },
    defaultVariants: {
      variant: 'nav',
    },
  },
);

const wordmarkVariants = cva('min-w-0 text-gold', {
  variants: {
    variant: {
      header:
        'max-w-[58vw] truncate font-display text-base font-bold tracking-[-0.02em] sm:max-w-none sm:text-xl',
    },
  },
  defaultVariants: {
    variant: 'header',
  },
});

type WordmarkProps = React.HTMLAttributes<HTMLSpanElement> &
  VariantProps<typeof wordmarkVariants>;

export function Wordmark({ className, variant, ...props }: WordmarkProps) {
  return (
    <span className={cn(wordmarkVariants({ variant }), className)} {...props} />
  );
}

export const sectionLabelVariants = cva(
  'max-w-full break-words text-xs font-normal tracking-[0.02em] text-brand-gold-ink sm:text-sm',
  {
    variants: {
      tone: {
        default: '',
      },
    },
    defaultVariants: {
      tone: 'default',
    },
  },
);

type SectionLabelProps = React.HTMLAttributes<HTMLParagraphElement> &
  VariantProps<typeof sectionLabelVariants>;

export function SectionLabel({ className, tone, ...props }: SectionLabelProps) {
  return (
    <p className={cn(sectionLabelVariants({ tone }), className)} {...props} />
  );
}

export function GoldText({
  className,
  ...props
}: React.HTMLAttributes<HTMLSpanElement>) {
  return <span className={cn('text-gold', className)} {...props} />;
}

export function MonoText({
  className,
  ...props
}: React.HTMLAttributes<HTMLSpanElement>) {
  return (
    <span
      className={cn(
        'font-mono text-sm font-medium leading-5 tabular-nums text-brand-copy',
        className,
      )}
      {...props}
    />
  );
}

type ActionLinkProps = React.ComponentProps<'a'> & {
  asChild?: boolean;
};

export const inlineActionLinkClassName =
  'inline-flex items-center gap-1 text-sm text-brand-ink transition-colors duration-150 ease-out hover:text-brand-gold-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary';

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
  'inline-flex items-center gap-1.5 text-sm text-brand-copy transition-colors duration-150 ease-out hover:text-brand-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary';

export function BackLink({
  className,
  asChild = false,
  ...props
}: ActionLinkProps) {
  const Comp = asChild ? Slot : 'a';
  return <Comp className={cn(backLinkClassName, className)} {...props} />;
}
<<<<<<< HEAD
=======

export const editorialLinkClassName =
  'text-brand-ink underline underline-offset-4 transition-colors duration-150 ease-out hover:text-brand-gold-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary';

export function EditorialLink({
  className,
  asChild = false,
  ...props
}: ActionLinkProps) {
  const Comp = asChild ? Slot : 'a';
  return <Comp className={cn(editorialLinkClassName, className)} {...props} />;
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
>>>>>>> 29c689c (feat(news): add public news detail route and Lexical renderer)


export const editorialLinkClassName =
  'text-brand-ink underline underline-offset-4 transition-colors duration-150 ease-out hover:text-brand-gold-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary';

export function EditorialLink({
  className,
  asChild = false,
  ...props
}: ActionLinkProps) {
  const Comp = asChild ? Slot : 'a';
  return <Comp className={cn(editorialLinkClassName, className)} {...props} />;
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
