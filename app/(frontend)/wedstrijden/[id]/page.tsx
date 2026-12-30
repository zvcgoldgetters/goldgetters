import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { findPublicMatchById } from '@/features/matches/data';
import { MatchDetail } from '@/features/matches/match-detail';
import { formatMatchTeams } from '@/features/matches/matches-list-utils';
import { buildPageMetadata } from '@/features/seo/metadata';

export const revalidate = 3600;

const getCachedMatch = cache(async (id: string) => findPublicMatchById(id));

type MatchDetailPageProps = {
  params: Promise<{ id: string }>;
};

export async function generateMetadata({
  params,
}: MatchDetailPageProps): Promise<Metadata> {
  const { id } = await params;
  const match = await getCachedMatch(id);
  if (!match) {
    return buildPageMetadata({
      title: 'Wedstrijd niet gevonden',
      path: `/wedstrijden/${encodeURIComponent(id)}`,
    });
  }

  return buildPageMetadata({
    title: formatMatchTeams(match),
    path: `/wedstrijden/${match.id}`,
  });
}

export default async function WedstrijdDetailPage({
  params,
}: MatchDetailPageProps) {
  const { id } = await params;
  const match = await getCachedMatch(id);
  if (!match) {
    notFound();
  }

  return <MatchDetail match={match} />;
}
