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
          <GoldgettersHeroTitleAccent variant="landing">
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
