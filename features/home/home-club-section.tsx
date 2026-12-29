import { nl } from '@/lib/i18n/nl';
import { MediaFrame } from '@/components/goldgetters/design/media-frame';
import {
  AccentBar,
  FeatureCopy,
  SectionBand,
  SplitColumn,
  SplitGrid,
  StatGrid,
  StatItem,
} from '@/components/goldgetters/design/section';
import {
  BodyText,
  DisplayTitle,
  SectionLabel,
} from '@/components/goldgetters/design/typography';
import type { HomePageData } from './home-selectors';

export function HomeClubSection({
  hero,
  corePlayers,
  clubTotals,
}: Pick<HomePageData, 'hero' | 'corePlayers' | 'clubTotals'>) {
  const copy = nl.frontend.home.club;
  const showCoreCount = hero !== null || corePlayers.length > 0;
  const coreCount = hero ? hero.coreCount : corePlayers.length;

  return (
    <SectionBand headingId="home-club-heading" tone="subtle">
      <SplitGrid>
        <SplitColumn>
          <FeatureCopy>
            <AccentBar />
            <SectionLabel>{copy.label}</SectionLabel>
            <DisplayTitle asChild size="intro">
              <h2 id="home-club-heading">{copy.title}</h2>
            </DisplayTitle>
            <BodyText size="base" measure="prose">
              {copy.body}
            </BodyText>
            <StatGrid>
              <StatItem value={copy.foundedValue} label={copy.foundedLabel} />
              {showCoreCount ? (
                <StatItem
                  value={String(coreCount)}
                  label={copy.corePlayersLabel}
                />
              ) : null}
              {clubTotals ? (
                <>
                  <StatItem
                    value={String(clubTotals.matchCount)}
                    label={copy.matchesPlayedLabel}
                  />
                  <StatItem
                    value={String(clubTotals.totalGoalsFor)}
                    label={copy.goalsLabel}
                  />
                </>
              ) : null}
            </StatGrid>
            {clubTotals ? (
              <BodyText size="compact" tone="muted">
                {copy.statsScopeNote}
              </BodyText>
            ) : null}
          </FeatureCopy>
        </SplitColumn>

        <SplitColumn>
          <MediaFrame
            variant="venueHero"
            rounded="xl"
            image={hero?.image ?? null}
            fallbackLabel="ZG"
            sizes="(max-width: 1024px) 100vw, 50vw"
          />
        </SplitColumn>
      </SplitGrid>
    </SectionBand>
  );
}
