import type { MetadataRoute } from 'next';
import { buildRobotsConfig } from '@/features/seo/metadata';

export default function robots(): MetadataRoute.Robots {
  return buildRobotsConfig();
}
