import { GoldgettersBreadcrumb } from '@/components/goldgetters/design/breadcrumb';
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
  const seasonLabel =
    seasonId === 'all'
      ? 'Alle seizoenen'
      : (data.seasons.find((season) => String(season.id) === seasonId)?.name ??
        null);
  return (
    <StatisticsPageLayout>
      {seasonLabel ? (
        <GoldgettersBreadcrumb
          parentHref="/statistieken"
          parentLabel="Statistieken"
          currentLabel={seasonLabel}
        />
      ) : null}
      <StatisticsContent data={data} opponents={opponents} />
    </StatisticsPageLayout>
  );
}
