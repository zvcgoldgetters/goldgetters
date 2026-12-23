import Link from 'next/link';
import { GoldgettersButton } from '@/components/goldgetters/design/button';
import {
  BodyText,
  DisplayTitle,
  SectionLabel,
} from '@/components/goldgetters/design/typography';
import { GoldgettersContainer } from '@/components/goldgetters/layout/container';
import { GoldgettersStack } from '@/components/goldgetters/layout/stack';

export const metadata = {
  title: 'Offline',
  description: 'Geen internetverbinding beschikbaar.',
  robots: { index: false, follow: false },
};

export default function OfflinePage() {
  return (
    <GoldgettersContainer>
      <GoldgettersStack gap="lg">
        <SectionLabel>Offline</SectionLabel>
        <DisplayTitle asChild size="intro">
          <h1>Geen internetverbinding.</h1>
        </DisplayTitle>
        <BodyText>
          Je bent momenteel offline. Controleer je verbinding en probeer het
          opnieuw om de nieuwste wedstrijden en berichten van ZVC Goldgetters te
          bekijken.
        </BodyText>
        <GoldgettersButton asChild tone="primary">
          <Link href="/">Terug naar startpagina</Link>
        </GoldgettersButton>
      </GoldgettersStack>
    </GoldgettersContainer>
  );
}
