import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { findPublicPlayerById } from '@/features/team/player-data';
import { PlayerDetail } from '@/features/team/player-detail';
import { buildPageMetadata } from '@/features/seo/metadata';

export const revalidate = 3600;

const getCachedPlayer = cache(async (id: string) => findPublicPlayerById(id));

type PlayerDetailPageProps = {
  params: Promise<{ id: string }>;
};

export async function generateMetadata({
  params,
}: PlayerDetailPageProps): Promise<Metadata> {
  const { id } = await params;
  const data = await getCachedPlayer(id);
  if (!data) {
    return {
      title: 'Speler niet gevonden',
      alternates: null,
      robots: { index: false, follow: false },
    };
  }

  return buildPageMetadata({
    title: data.player.name,
    path: `/team/${data.player.id}`,
  });
}

export default async function TeamPlayerDetailPage({
  params,
}: PlayerDetailPageProps) {
  const { id } = await params;
  const data = await getCachedPlayer(id);
  if (!data) {
    notFound();
  }

  return <PlayerDetail data={data} />;
}
