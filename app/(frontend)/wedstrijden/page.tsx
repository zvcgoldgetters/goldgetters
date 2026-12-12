import type { Metadata } from 'next';
import { MatchesPage } from '@/features/matches/matches-page';
import { buildPageMetadata } from '@/lib/seo';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = buildPageMetadata({
  title: 'Wedstrijden',
  path: '/wedstrijden',
});

export default function WedstrijdenPage() {
  return <MatchesPage />;
}
