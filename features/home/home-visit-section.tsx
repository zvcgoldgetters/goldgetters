import { nl } from '@/lib/i18n/nl';
import { MediaFrame } from '@/components/goldgetters/design/media-frame';
import {
  AccentBar,
  ActionCard,
  ActionStack,
  FeatureCopy,
  SectionBand,
  SplitColumn,
  SplitGrid,
} from '@/components/goldgetters/design/section';
import {
  BodyText,
  DisplayTitle,
  SectionLabel,
} from '@/components/goldgetters/design/typography';
import type { HomePageData } from './home-selectors';

export function HomeVisitSection({
  hero,
  albums,
}: Pick<HomePageData, 'hero' | 'albums'>) {
  const copy = nl.frontend.home.visit;
  const visitImage = hero?.image ?? albums[0]?.coverImage ?? null;

  return (
    <SectionBand headingId="home-visit-heading" tone="subtle">
      <SplitGrid>
        <SplitColumn>
          <MediaFrame
            variant="venueHero"
            rounded="xl"
            image={visitImage}
            fallbackLabel="ZG"
            sizes="(max-width: 1024px) 100vw, 50vw"
          />
        </SplitColumn>

        <SplitColumn>
          <FeatureCopy>
            <AccentBar />
            <SectionLabel>{copy.label}</SectionLabel>
            <DisplayTitle asChild size="intro">
              <h2 id="home-visit-heading">{copy.title}</h2>
            </DisplayTitle>
            <BodyText size="base" measure="prose">
              {copy.body}
            </BodyText>
          </FeatureCopy>
          <ActionStack>
            <ActionCard
              href="/wedstrijden"
              title={copy.supportTitle}
              body={copy.supportBody}
            />
            <ActionCard
              href="/contact"
              title={copy.contactTitle}
              body={copy.contactBody}
            />
          </ActionStack>
        </SplitColumn>
      </SplitGrid>
    </SectionBand>
  );
}
