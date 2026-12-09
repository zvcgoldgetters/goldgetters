import { Suspense } from 'react';
import { LoadingStatus } from '@/components/goldgetters/design/loading-status';
import { GoldgettersContainer } from '@/components/goldgetters/layout/container';
import { GoldgettersStack } from '@/components/goldgetters/layout/stack';
import { GoldgettersStage } from '@/components/goldgetters/layout/stage';
import { Separator } from '@/components/ui/separator';
import { findPublicStatistics } from './data';
import { StatisticsContent, StatisticsIntro } from './statistics-view';

type StatisticsPageProps = {
  seasonId?: string;
};

export function StatisticsPage({ seasonId }: StatisticsPageProps) {
  return (
    <GoldgettersStage variant="spotlight">
      <GoldgettersContainer spacing="md">
        <GoldgettersStack gap="lg">
          <StatisticsIntro />
          <Suspense
            fallback={
              <>
                <Separator />
                <LoadingStatus>Statistieken laden...</LoadingStatus>
              </>
            }
          >
            <StatisticsData seasonId={seasonId} />
          </Suspense>
        </GoldgettersStack>
      </GoldgettersContainer>
    </GoldgettersStage>
  );
}

async function StatisticsData({ seasonId }: StatisticsPageProps) {
  const data = await findPublicStatistics(seasonId);
  return <StatisticsContent data={data} />;
}
