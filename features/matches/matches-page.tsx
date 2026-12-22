import { Suspense } from 'react';
import { GoldgettersContainer } from '@/components/goldgetters/layout/container';
import { GoldgettersStack } from '@/components/goldgetters/layout/stack';
import { GoldgettersStage } from '@/components/goldgetters/layout/stage';
import { findPublicMatches } from './data';
import {
  MatchesContent,
  MatchesIntro,
  MatchesLoadingSkeleton,
} from './matches-list';

export function MatchesPage() {
  return (
    <GoldgettersStage variant="spotlight">
      <GoldgettersContainer spacing="sm" width="editorial">
        <GoldgettersStack gap="lg">
          <MatchesIntro />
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
