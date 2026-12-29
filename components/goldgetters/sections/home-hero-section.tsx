import { nl } from '@/lib/i18n/nl';
import {
  GoldgettersHero,
  GoldgettersHeroTitleAccent,
} from '@/components/goldgetters/design/hero';

export function HomeHeroSection() {
  return (
    <GoldgettersHero
      variant="landing"
      eyebrow={nl.frontend.homeHeroSection.eyebrow}
      titleTemplate={
        <>
          ZVC{' '}
          <GoldgettersHeroTitleAccent className="not-dark:break-normal not-dark:bg-none not-dark:text-[#715516] not-dark:[-webkit-text-fill-color:currentColor] not-dark:animate-none not-dark:lg:inline">
            Goldgetters
          </GoldgettersHeroTitleAccent>
        </>
      }
      subtitle={nl.frontend.metadata.description}
      ctaLabel={nl.frontend.homeHeroSection.matchesCta}
      ctaHref="/wedstrijden"
      secondaryCtaLabel={nl.frontend.homeHeroSection.contactCta}
      secondaryCtaHref="/contact"
    />
  );
}
