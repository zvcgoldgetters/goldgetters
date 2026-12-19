import { Suspense } from 'react';
import { BodyText } from '@/components/goldgetters/design/typography';
import { GoldgettersContainer } from '@/components/goldgetters/layout/container';
import { GoldgettersStack } from '@/components/goldgetters/layout/stack';
import { GoldgettersStage } from '@/components/goldgetters/layout/stage';
import { Separator } from '@/components/ui/separator';
import { findPublicTeamRoster } from './data';
import { TeamIntro, TeamRosterContent } from './team-roster';

export function TeamPage() {
  return (
    <GoldgettersStage variant="spotlight">
      <GoldgettersContainer spacing="md">
        <GoldgettersStack gap="lg">
          <TeamIntro />
          <Suspense
            fallback={
              <>
                <Separator />
                <BodyText size="base" tone="muted" role="status">
                  Ploeg laden...
                </BodyText>
              </>
            }
          >
            <TeamData />
          </Suspense>
        </GoldgettersStack>
      </GoldgettersContainer>
    </GoldgettersStage>
  );
}

async function TeamData() {
  const roster = await findPublicTeamRoster();
  return <TeamRosterContent roster={roster} />;
}
