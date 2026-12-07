import type { Metadata } from 'next';
import { findPublicMatches } from '@/features/matches/data';
import { MatchesList } from '@/features/matches/matches-list';
import { buildPageMetadata } from '@/lib/seo';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = buildPageMetadata({
  title: 'Wedstrijden',
  path: '/wedstrijden',
});

export default async function WedstrijdenPage() {
  const matches = await findPublicMatches();
  return <MatchesList matches={matches} />;
}
