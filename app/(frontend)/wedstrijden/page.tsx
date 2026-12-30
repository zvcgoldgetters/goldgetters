import type { Metadata } from 'next';
import { MatchesPage } from '@/features/matches/matches-page';
import { buildPageMetadata } from '@/features/seo/metadata';

export const revalidate = 3600;

export const metadata: Metadata = buildPageMetadata({
  title: 'Wedstrijden',
  path: '/wedstrijden',
});

export default function WedstrijdenPage() {
  return <MatchesPage />;
}
