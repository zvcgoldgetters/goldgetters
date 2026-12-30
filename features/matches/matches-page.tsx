import { Suspense } from 'react';
import { GoldgettersContainer } from '@/components/goldgetters/layout/container';
import { GoldgettersStack } from '@/components/goldgetters/layout/stack';
import { GoldgettersStage } from '@/components/goldgetters/layout/stage';
import { getSiteUrl } from '@/lib/site-url';
import { findPublicMatches } from './data';
import { MatchesContent } from './matches-list';
import { MatchesLoadingSkeleton } from './matches-list-ui';

export function MatchesPage() {
  const siteOrigin = getSiteUrl().origin;

  return (
    <GoldgettersStage variant="spotlight">
      <GoldgettersContainer spacing="sm" width="editorial">
        <GoldgettersStack gap="lg">
          <Suspense
            fallback={<MatchesLoadingSkeleton siteOrigin={siteOrigin} />}
          >
            <MatchesData siteOrigin={siteOrigin} />
          </Suspense>
        </GoldgettersStack>
      </GoldgettersContainer>
    </GoldgettersStage>
  );
}

async function MatchesData({ siteOrigin }: { siteOrigin: string }) {
  const matches = await findPublicMatches();
  return <MatchesContent matches={matches} siteOrigin={siteOrigin} />;
}
