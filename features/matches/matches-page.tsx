import { Suspense } from 'react';
import { BodyText } from '@/components/goldgetters/design/typography';
import { GoldgettersContainer } from '@/components/goldgetters/layout/container';
import { GoldgettersStack } from '@/components/goldgetters/layout/stack';
import { GoldgettersStage } from '@/components/goldgetters/layout/stage';
import { Separator } from '@/components/ui/separator';
import { findPublicMatches } from './data';
import { MatchesContent, MatchesIntro } from './matches-list';

export function MatchesPage() {
  return (
    <GoldgettersStage variant="spotlight">
      <GoldgettersContainer spacing="md">
        <GoldgettersStack gap="lg">
          <MatchesIntro />
          <Suspense
            fallback={
              <>
                <Separator />
                <BodyText size="base" tone="muted" role="status">
                  Wedstrijden laden...
                </BodyText>
              </>
            }
          >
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
