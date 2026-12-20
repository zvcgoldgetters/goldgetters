import { Suspense } from 'react';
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
          <Suspense fallback={<TeamRosterLoading />}>
            <TeamData />
          </Suspense>
        </GoldgettersStack>
      </GoldgettersContainer>
    </GoldgettersStage>
  );
}

function TeamRosterLoading() {
  return (
    <>
      <Separator />
      <div
        aria-label="Ploeg laden"
        className="flex flex-col gap-6"
        role="status"
      >
        <p className="text-sm text-muted-foreground">Ploeg laden...</p>
      </div>
    </>
  );
}

async function TeamData() {
  const roster = await findPublicTeamRoster();
  return <TeamRosterContent roster={roster} />;
}
