import type React from 'react';
import Image from 'next/image';
import { cva, type VariantProps } from 'class-variance-authority';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { cn } from '@/components/ui/utils';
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
        'min-h-[20rem] pb-8 pt-10 sm:min-h-[22rem] sm:pb-10 sm:pt-12 lg:min-h-[24rem] lg:pb-12 lg:pt-14',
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
const heroTitleAccentClass = cva('block break-all text-gold sm:break-normal', {
  variants: {
    variant: {
      default: '',
      landing:
        'not-dark:break-normal not-dark:bg-none not-dark:text-[#715516] not-dark:[-webkit-text-fill-color:currentColor] not-dark:animate-none lg:inline',
    },
  },
  defaultVariants: {
    variant: 'default',
  },
});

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
  variant,
  ...props
}: React.ComponentProps<'span'> & VariantProps<typeof heroTitleAccentClass>) {
  return (
    <span
      className={cn(heroTitleAccentClass({ variant }), className)}
      {...props}
    />
  );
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
    <GoldgettersHeroStage
      data-home-hero={variant === 'landing' ? '' : undefined}
      className={
        variant === 'landing'
          ? 'border-b border-brand-border not-dark:bg-[image:radial-gradient(ellipse_at_88%_22%,#efe8d9,transparent_63%),linear-gradient(115deg,#faf8f3,#f7f4ed)] dark:bg-[image:radial-gradient(ellipse_at_76%_50%,rgb(212_175_55/0.12),transparent_56%),linear-gradient(135deg,#0c0b09_0%,#14120e_52%,#0b0a08_100%)]'
          : undefined
      }
    >
      <GoldgettersHeroOverlayGrid
        className={variant === 'landing' ? 'not-dark:hidden' : undefined}
      />
      <GoldgettersHeroBeamLeft
        className={variant === 'landing' ? 'hidden' : undefined}
        aria-hidden="true"
      />
      <GoldgettersHeroBeamRight
        className={variant === 'landing' ? 'hidden' : undefined}
        aria-hidden="true"
      />
      {variant === 'landing' ? (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 select-none"
        >
          <GoldgettersContainer className="relative h-full">
            <div className="absolute right-5 top-1/2 hidden w-[16rem] -translate-y-1/2 sm:right-8 sm:block lg:w-[20rem]">
              <Image
                src="/logo-goldgetters.png"
                alt=""
                width={512}
                height={512}
                className="h-auto w-full object-contain opacity-[0.06] [mask-image:radial-gradient(ellipse_at_center,black_62%,transparent_100%)] dark:opacity-[0.1]"
              />
            </div>
          </GoldgettersContainer>
        </div>
      ) : null}

      <GoldgettersHeroContainer variant={variant} className="relative z-10">
        <GoldgettersHeroContent>
          <SectionLabel
            className={
              variant === 'landing'
                ? 'flex items-center gap-3 before:h-px before:w-6 before:shrink-0 before:bg-[#a47730] dark:before:bg-primary'
                : undefined
            }
          >
            {eyebrow}
          </SectionLabel>
          <GoldgettersHeroTitle variant={variant}>
            <DisplayTitle
              asChild
              size="hero"
              className={cn(
                'max-w-full',
                variant === 'landing' &&
                  'not-dark:text-[2.5rem] not-dark:leading-[1.1] not-dark:sm:text-[3.75rem]',
              )}
            >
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
              tone={variant === 'landing' ? 'gold' : 'primary'}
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
