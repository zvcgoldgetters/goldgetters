import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import {
  findPublicOpponentDetail,
  findPublicOpponentSlugs,
} from '@/features/statistics/data';
import { OpponentDetailView } from '@/features/statistics/opponent-detail-view';
import { buildPageMetadata } from '@/features/seo/metadata';

export const revalidate = 3600;

type OpponentDetailPageProps = {
  params: Promise<{ slug: string }>;
};

export async function generateStaticParams() {
  const slugs = await findPublicOpponentSlugs();
  return slugs.map((slug) => ({ slug }));
}

export async function generateMetadata({
  params,
}: OpponentDetailPageProps): Promise<Metadata> {
  const { slug } = await params;
  const opponent = await findPublicOpponentDetail(slug);
  if (!opponent) {
    return buildPageMetadata({
      title: 'Tegenstander niet gevonden',
      path: `/statistieken/tegenstanders/${encodeURIComponent(slug)}`,
    });
  }
  return buildPageMetadata({
    title: opponent.name,
    path: `/statistieken/tegenstanders/${encodeURIComponent(opponent.slug)}`,
  });
}

export default async function OpponentDetailPage({
  params,
}: OpponentDetailPageProps) {
  const { slug } = await params;
  const opponent = await findPublicOpponentDetail(slug);
  if (!opponent) {
    notFound();
  }
  return <OpponentDetailView opponent={opponent} />;
}
