import type { MetadataRoute } from 'next';
import { buildSitemapEntries } from '@/features/seo/metadata';
import { listPublishedNewsSlugs } from '@/features/news/data';

export const dynamic = 'force-dynamic';

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const slugs = await listPublishedNewsSlugs();
  return buildSitemapEntries(slugs.map((slug) => ({ slug })));
}
