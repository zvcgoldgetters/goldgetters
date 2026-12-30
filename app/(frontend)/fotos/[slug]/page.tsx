import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { AlbumDetail } from '@/features/albums/album-detail';
import {
  findPublishedAlbumBySlug,
  listPublishedAlbumSlugs,
} from '@/features/albums/data';
import { buildPageMetadata } from '@/features/seo/metadata';

export const revalidate = 3600;
export const dynamicParams = true;

export async function generateStaticParams(): Promise<{ slug: string }[]> {
  return listPublishedAlbumSlugs();
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const album = await findPublishedAlbumBySlug(slug);
  if (!album) {
    return buildPageMetadata({
      title: 'Album niet gevonden',
      path: `/fotos/${slug}`,
    });
  }

  return buildPageMetadata({
    title: album.title,
    path: `/fotos/${album.slug}`,
  });
}

export default async function FotoAlbumDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const album = await findPublishedAlbumBySlug(slug);
  if (!album) {
    notFound();
  }

  return <AlbumDetail album={album} />;
}
