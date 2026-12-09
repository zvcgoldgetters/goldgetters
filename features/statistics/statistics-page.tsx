import { Suspense } from 'react';
import { LoadingStatus } from '@/components/goldgetters/design/loading-status';
import { Separator } from '@/components/ui/separator';
import { findPublicStatistics } from './data';
import { StatisticsContent, StatisticsPageLayout } from './statistics-view';

type StatisticsPageProps = {
  seasonId?: string;
};

export function StatisticsPage({ seasonId }: StatisticsPageProps) {
  return (
    <StatisticsPageLayout>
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
    </StatisticsPageLayout>
  );
}

async function StatisticsData({ seasonId }: StatisticsPageProps) {
  const data = await findPublicStatistics(seasonId);
  return <StatisticsContent data={data} />;
}
