import type { Metadata } from 'next';
import { AlbumsIndex } from '@/features/albums/albums-index';
import { findPublishedAlbums } from '@/features/albums/data';
import { buildPageMetadata } from '@/features/seo/metadata';

export const revalidate = 3600;

export const metadata: Metadata = buildPageMetadata({
  title: 'Fotoalbums',
  path: '/fotos',
});

export default async function FotosPage() {
  const result = await findPublishedAlbums(1);
  return <AlbumsIndex result={result} />;
}
