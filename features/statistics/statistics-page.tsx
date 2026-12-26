import { findPublicStatistics } from './data';
import { StatisticsContent, StatisticsPageLayout } from './statistics-view';

type StatisticsPageProps = {
  seasonId?: string;
};

export async function StatisticsPage({ seasonId }: StatisticsPageProps) {
  const data = await findPublicStatistics(seasonId);
  return (
    <StatisticsPageLayout>
      <StatisticsContent data={data} />
    </StatisticsPageLayout>
  );
}
