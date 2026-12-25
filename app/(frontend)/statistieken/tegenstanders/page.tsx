import type { Metadata } from 'next';
import Link from 'next/link';
import {
  GoldgettersCard,
  GoldgettersCardContent,
} from '@/components/goldgetters/design/card';
import {
  BodyText,
  DisplayTitle,
  SectionLabel,
} from '@/components/goldgetters/design/typography';
import { GoldgettersContainer } from '@/components/goldgetters/layout/container';
import { GoldgettersStack } from '@/components/goldgetters/layout/stack';
import { GoldgettersStage } from '@/components/goldgetters/layout/stage';
import { Button } from '@/components/ui/button';
import { findPublicOpponentStatistics } from '@/features/statistics/data';
import { OpponentsTable } from '@/features/statistics/opponents-table';
import { buildPageMetadata } from '@/lib/seo';

export const revalidate = 3600;

export const metadata: Metadata = buildPageMetadata({
  title: 'Tegenstanders',
  path: '/statistieken/tegenstanders',
});

export default async function OpponentsStatisticsPage() {
  const opponents = await findPublicOpponentStatistics();

  return (
    <GoldgettersStage>
      <GoldgettersContainer spacing="sm">
        <GoldgettersStack gap="xl">
          <GoldgettersStack gap="md">
            <SectionLabel>Wedstrijdstatistieken</SectionLabel>
            <DisplayTitle asChild size="intro">
              <h1>Statistieken tegenstanders</h1>
            </DisplayTitle>
            <BodyText>
              Uitslagen tegen elke tegenstander, op basis van gespeelde
              wedstrijden.
            </BodyText>
            <Button variant="outline" size="sm" asChild>
              <Link href="/statistieken">Alle statistieken</Link>
            </Button>
          </GoldgettersStack>

          <GoldgettersCard>
            <GoldgettersCardContent>
              <OpponentsTable opponents={opponents} />
            </GoldgettersCardContent>
          </GoldgettersCard>
        </GoldgettersStack>
      </GoldgettersContainer>
    </GoldgettersStage>
  );
}
