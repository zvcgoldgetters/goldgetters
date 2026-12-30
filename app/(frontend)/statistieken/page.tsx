import type { Metadata } from 'next';
import { StatisticsPage } from '@/features/statistics/statistics-page';
import { buildPageMetadata } from '@/features/seo/metadata';

export const revalidate = 3600;

export const metadata: Metadata = buildPageMetadata({
  title: 'Statistieken',
  path: '/statistieken',
});

export default function StatistiekenPage() {
  return <StatisticsPage />;
}
