import type { Metadata } from 'next';
import { NewsList } from '@/features/news/news-list';
import { listPublishedNews } from '@/features/news/list-data';
import { buildPageMetadata } from '@/features/seo/metadata';

export const metadata: Metadata = buildPageMetadata({
  title: 'Nieuws',
  path: '/nieuws',
});

export const revalidate = 3600;

export default async function NieuwsPage() {
  const listing = await listPublishedNews(1);

  return <NewsList {...listing} />;
}
