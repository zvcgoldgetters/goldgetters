import { Suspense } from 'react';
import { StatisticsLoadingSkeleton } from './statistics-skeleton';
import { findPublicOpponentStatistics, findPublicStatistics } from './data';
import { StatisticsContent, StatisticsPageLayout } from './statistics-view';

type StatisticsPageProps = {
  seasonId?: string;
};

export function StatisticsPage({ seasonId }: StatisticsPageProps) {
  return (
    <StatisticsPageLayout>
      <Suspense fallback={<StatisticsLoadingSkeleton />}>
        <StatisticsData seasonId={seasonId} />
      </Suspense>
    </StatisticsPageLayout>
  );
}

async function StatisticsData({ seasonId }: StatisticsPageProps) {
  const data = await findPublicStatistics(seasonId);
  const opponents =
    data.selectedSeasonId === null
      ? await findPublicOpponentStatistics()
      : undefined;
  return <StatisticsContent data={data} opponents={opponents} />;
}
