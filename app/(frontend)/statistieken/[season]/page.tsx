import type { Metadata } from 'next';
import { findPublicSeasonParams } from '@/features/statistics/data';
import { StatisticsPage } from '@/features/statistics/statistics-page';
import { buildPageMetadata } from '@/features/seo/metadata';

export const dynamicParams = true;
export const revalidate = 3600;

type StatistiekenSeasonPageProps = {
  params: Promise<{ season: string }>;
};

export async function generateStaticParams(): Promise<{ season: string }[]> {
  const seasons = await findPublicSeasonParams();
  return seasons.map((season) => ({ season }));
}

export async function generateMetadata({
  params,
}: StatistiekenSeasonPageProps): Promise<Metadata> {
  const { season } = await params;
  return buildPageMetadata({
    title: 'Statistieken',
    path: `/statistieken/${encodeURIComponent(decodeURIComponent(season))}`,
  });
}

export default async function StatistiekenSeasonPage({
  params,
}: StatistiekenSeasonPageProps) {
  const { season } = await params;
  return <StatisticsPage seasonId={decodeURIComponent(season)} />;
}
