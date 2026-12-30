import type { Metadata } from 'next';
import { TeamPage } from '@/features/team/team-page';
import { buildPageMetadata } from '@/features/seo/metadata';

export const revalidate = 3600;

export const metadata: Metadata = buildPageMetadata({
  title: 'Team',
  path: '/team',
});

export default function TeamRoutePage() {
  return <TeamPage />;
}
