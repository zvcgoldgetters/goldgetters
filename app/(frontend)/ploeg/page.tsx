import type { Metadata } from 'next';
import { findPublicTeamRoster } from '@/features/team/data';
import { TeamRoster } from '@/features/team/team-roster';
import { buildPageMetadata } from '@/lib/seo';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = buildPageMetadata({
  title: 'Ploeg',
  path: '/ploeg',
});

export default async function PloegPage() {
  const roster = await findPublicTeamRoster();
  return <TeamRoster roster={roster} />;
}
