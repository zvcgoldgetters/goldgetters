import type { MetadataRoute } from 'next';
import { buildSitemapEntries } from '@/features/seo/metadata';

export const dynamic = 'force-dynamic';

// Omit /nieuws/<slug> entries until app/(frontend)/nieuws/[slug]/page.tsx exists under #97.
export default function sitemap(): MetadataRoute.Sitemap {
  return buildSitemapEntries();
}
