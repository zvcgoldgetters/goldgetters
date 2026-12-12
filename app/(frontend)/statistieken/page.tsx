import type { Metadata } from 'next';
import { StatisticsPage } from '@/features/statistics/statistics-page';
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
  return <StatisticsPage seasonId={seizoen} />;
}
