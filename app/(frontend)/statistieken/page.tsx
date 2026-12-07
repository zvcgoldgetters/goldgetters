import type { Metadata } from 'next';
import { findPublicStatistics } from '@/features/statistics/data';
import { StatisticsView } from '@/features/statistics/statistics-view';
import { buildPageMetadata } from '@/lib/seo';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = buildPageMetadata({
  title: 'Statistieken',
  path: '/statistieken',
});

type StatistiekenPageProps = {
  searchParams: Promise<{ seizoen?: string }>;
};

export default async function StatistiekenPage({
  searchParams,
}: StatistiekenPageProps) {
  const { seizoen } = await searchParams;
  const data = await findPublicStatistics(seizoen);
  return <StatisticsView data={data} />;
}
