import React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { cn } from '@/lib/utils';
import { GoldgettersButton } from '@/components/goldgetters/design/button';
import {
  DisplayTitle,
  SectionLabel,
} from '@/components/goldgetters/design/typography';
import { GoldgettersContainer } from '@/components/goldgetters/layout/container';
import { GoldgettersGrid } from '@/components/goldgetters/layout/grid';

const heroStageClass = cva(
  'relative overflow-clip bg-[image:var(--brand-hero-background)]',
);

const heroOverlayGridClass = cva(
  'pointer-events-none absolute inset-0 opacity-20 [background-image:var(--brand-hero-grid)] [background-size:72px_72px] [mask-image:linear-gradient(180deg,black,transparent_92%)]',
);

const heroBeamLeftClass = cva(
  'pointer-events-none absolute inset-y-[-12%] left-[-9rem] w-[34rem] rounded-full bg-[image:var(--brand-hero-beam-left)] rotate-[18deg] opacity-50 blur-[14px]',
);

const heroBeamRightClass = cva(
  'pointer-events-none absolute inset-y-[-12%] right-[-11rem] w-[34rem] rounded-full bg-[image:var(--brand-hero-beam-right)] rotate-[18deg] opacity-50 blur-[14px]',
);

const heroContainerLayoutClass = cva('', {
  variants: {
    variant: {
      default:
        'min-h-[30rem] pb-7 pt-14 sm:min-h-[calc(100dvh-5rem)] lg:pb-6 lg:pt-14 [@media(max-height:900px)]:pt-11 [@media(max-height:900px)]:pb-5 [@media(max-height:780px)]:pt-9 [@media(max-height:780px)]:pb-3',
      xl: 'min-h-[30rem] pb-8 pt-12 sm:min-h-[calc(100dvh-5rem)] sm:pb-9 sm:pt-16 lg:pb-8 lg:pt-16 [@media(max-height:900px)]:pt-12 [@media(max-height:900px)]:pb-6 [@media(max-height:780px)]:pt-10 [@media(max-height:780px)]:pb-4',
      compact:
        'min-h-[28rem] pb-5 pt-10 sm:min-h-[calc(100dvh-5rem)] lg:pb-4 lg:pt-10 [@media(max-height:900px)]:pt-8 [@media(max-height:900px)]:pb-4 [@media(max-height:780px)]:pt-7 [@media(max-height:780px)]:pb-3',
      landing:
        'min-h-[26rem] pb-12 pt-14 sm:min-h-[30rem] sm:pb-14 sm:pt-16 lg:min-h-[32rem] lg:pb-16 lg:pt-20',
    },
  },
  defaultVariants: {
    variant: 'default',
  },
});

const heroContentClass = cva(
  'min-w-0 w-full max-w-full lg:col-span-2 lg:max-w-3xl',
);
const heroTitleClass = cva('', {
  variants: {
    variant: {
      default: 'mt-4',
      xl: 'mt-5',
      compact: 'mt-3',
      landing: 'mt-4',
    },
  },
  defaultVariants: {
    variant: 'default',
  },
});
const heroActionsClass = cva('flex flex-col gap-4 sm:flex-row', {
  variants: {
    variant: {
      default: 'mt-6 [@media(max-height:900px)]:mt-4',
      xl: 'mt-7 [@media(max-height:900px)]:mt-5',
      compact: 'mt-4 [@media(max-height:900px)]:mt-3',
      landing: 'mt-7',
    },
  },
  defaultVariants: {
    variant: 'default',
  },
});
const heroTitleAccentClass = cva('block break-all text-gold sm:break-normal');

export function GoldgettersHeroStage({
  className,
  ...props
}: React.ComponentProps<'section'>) {
  return <section className={cn(heroStageClass(), className)} {...props} />;
}

export function GoldgettersHeroOverlayGrid({
  className,
  ...props
}: React.ComponentProps<'div'>) {
  return <div className={cn(heroOverlayGridClass(), className)} {...props} />;
}

export function GoldgettersHeroBeamLeft({
  className,
  ...props
}: React.ComponentProps<'div'>) {
  return <div className={cn(heroBeamLeftClass(), className)} {...props} />;
}

export function GoldgettersHeroBeamRight({
  className,
  ...props
}: React.ComponentProps<'div'>) {
  return <div className={cn(heroBeamRightClass(), className)} {...props} />;
}

export function GoldgettersHeroContainer({
  className,
  children,
  variant,
  ...props
}: React.ComponentProps<typeof GoldgettersContainer> &
  VariantProps<typeof heroContainerLayoutClass>) {
  return (
    <GoldgettersContainer {...props}>
      <GoldgettersGrid
        columns="hero"
        align="startCenterLg"
        gap="hero"
        className={cn(heroContainerLayoutClass({ variant }), className)}
      >
        {children}
      </GoldgettersGrid>
    </GoldgettersContainer>
  );
}

export function GoldgettersHeroContent({
  className,
  ...props
}: React.ComponentProps<'div'>) {
  return <div className={cn(heroContentClass(), className)} {...props} />;
}

export function GoldgettersHeroTitle({
  className,
  variant,
  ...props
}: React.ComponentProps<'div'> & VariantProps<typeof heroTitleClass>) {
  return (
    <div className={cn(heroTitleClass({ variant }), className)} {...props} />
  );
}

export function GoldgettersHeroActions({
  className,
  variant,
  ...props
}: React.ComponentProps<'div'> & VariantProps<typeof heroActionsClass>) {
  return (
    <div className={cn(heroActionsClass({ variant }), className)} {...props} />
  );
}

export function GoldgettersHeroTitleAccent({
  className,
  ...props
}: React.ComponentProps<'span'>) {
  return <span className={cn(heroTitleAccentClass(), className)} {...props} />;
}

type GoldgettersHeroProps = {
  eyebrow: string;
  titleTemplate: React.ReactNode;
  subtitle?: string;
  ctaLabel: string;
  ctaHref: string;
  secondaryCtaLabel?: string;
  secondaryCtaHref?: string;
} & VariantProps<typeof heroContainerLayoutClass>;

export function GoldgettersHero({
  eyebrow,
  titleTemplate,
  subtitle,
  ctaLabel,
  ctaHref,
  secondaryCtaLabel,
  secondaryCtaHref,
  variant = 'default',
}: GoldgettersHeroProps) {
  return (
    <GoldgettersHeroStage>
      <GoldgettersHeroOverlayGrid />
      <GoldgettersHeroBeamLeft aria-hidden="true" />
      <GoldgettersHeroBeamRight aria-hidden="true" />

      <GoldgettersHeroContainer variant={variant}>
        <GoldgettersHeroContent>
          <SectionLabel>{eyebrow}</SectionLabel>
          <GoldgettersHeroTitle variant={variant}>
            <DisplayTitle asChild size="hero" className="max-w-full">
              <h1 className="max-w-full break-words">{titleTemplate}</h1>
            </DisplayTitle>
          </GoldgettersHeroTitle>
          {subtitle ? (
            <p className="mt-5 max-w-2xl text-base leading-7 text-brand-copy sm:text-lg sm:leading-8">
              {subtitle}
            </p>
          ) : null}
          <GoldgettersHeroActions variant={variant}>
            <GoldgettersButton
              asChild
              size="lg"
              className="min-h-11 w-full sm:w-auto"
            >
              <Link href={ctaHref}>
                {ctaLabel}
                <ArrowRight data-icon="inline-end" />
              </Link>
            </GoldgettersButton>
            {secondaryCtaLabel && secondaryCtaHref ? (
              <GoldgettersButton
                asChild
                tone="secondary"
                size="lg"
                className="min-h-11 w-full sm:w-auto"
              >
                <Link href={secondaryCtaHref}>{secondaryCtaLabel}</Link>
              </GoldgettersButton>
            ) : null}
          </GoldgettersHeroActions>
        </GoldgettersHeroContent>
      </GoldgettersHeroContainer>
    </GoldgettersHeroStage>
  );
}
