import { findPublicOpponentStatistics, findPublicStatistics } from './data';
import { StatisticsContent, StatisticsPageLayout } from './statistics-view';

type StatisticsPageProps = {
  seasonId?: string;
};

export async function StatisticsPage({ seasonId }: StatisticsPageProps) {
  const data = await findPublicStatistics(seasonId);
  const opponents =
    data.selectedSeasonId === null
      ? await findPublicOpponentStatistics()
      : undefined;
  return (
    <StatisticsPageLayout>
      <StatisticsContent data={data} opponents={opponents} />
    </StatisticsPageLayout>
  );
}
