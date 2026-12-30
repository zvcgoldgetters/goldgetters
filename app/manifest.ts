import type { MetadataRoute } from 'next';
import { buildManifestConfig } from '@/features/seo/metadata';

export default function manifest(): MetadataRoute.Manifest {
  return buildManifestConfig();
}
