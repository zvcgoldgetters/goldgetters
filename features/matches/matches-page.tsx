import { Suspense } from 'react';
import { GoldgettersContainer } from '@/components/goldgetters/layout/container';
import { GoldgettersStack } from '@/components/goldgetters/layout/stack';
import { GoldgettersStage } from '@/components/goldgetters/layout/stage';
import { getSiteUrl } from '@/lib/seo';
import { findPublicMatches } from './data';
import {
  MatchesContent,
  MatchesIntro,
  MatchesLoadingSkeleton,
} from './matches-list';

export function MatchesPage() {
  const siteOrigin = getSiteUrl().origin;

  return (
    <GoldgettersStage variant="spotlight">
      <GoldgettersContainer spacing="sm" width="editorial">
        <GoldgettersStack gap="lg">
          <MatchesIntro siteOrigin={siteOrigin} />
          <Suspense fallback={<MatchesLoadingSkeleton />}>
            <MatchesData />
          </Suspense>
        </GoldgettersStack>
      </GoldgettersContainer>
    </GoldgettersStage>
  );
}

async function MatchesData() {
  const matches = await findPublicMatches();
  return <MatchesContent matches={matches} />;
}
