import { StatisticsLoadingSkeleton } from '@/features/statistics/statistics-skeleton';
import { StatisticsPageLayout } from '@/features/statistics/statistics-view';

export default function StatistiekenLoading() {
  return (
    <StatisticsPageLayout>
      <StatisticsLoadingSkeleton />
    </StatisticsPageLayout>
  );
}
