import type { Metadata } from 'next';
import { notFound, permanentRedirect } from 'next/navigation';
import { AlbumsIndex } from '@/features/albums/albums-index';
import { findPublishedAlbums } from '@/features/albums/data';
import { buildPageMetadata } from '@/features/seo/metadata';

export const revalidate = 3600;

type AlbumsPageProps = {
  params: Promise<{ page: string }>;
};

function parsePageParam(raw: string): number | null {
  if (!/^\d+$/.test(raw)) {
    return null;
  }
  const parsed = Number(raw);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
}

export async function generateStaticParams(): Promise<{ page: string }[]> {
  const firstPage = await findPublishedAlbums(1);
  if (firstPage.totalPages <= 1) {
    return [];
  }
  return Array.from({ length: firstPage.totalPages - 1 }, (_, index) => ({
    page: String(index + 2),
  }));
}

export async function generateMetadata({
  params,
}: AlbumsPageProps): Promise<Metadata> {
  const { page: rawPage } = await params;
  const page = parsePageParam(rawPage);
  if (!page || page === 1) {
    return buildPageMetadata({
      title: 'Fotoalbums',
      path: '/fotos',
    });
  }
  return buildPageMetadata({
    title: `Fotoalbums – pagina ${page}`,
    path: `/fotos/pagina/${page}`,
  });
}

export default async function FotosPaginatedPage({ params }: AlbumsPageProps) {
  const { page: rawPage } = await params;
  const page = parsePageParam(rawPage);
  if (!page) {
    notFound();
  }
  if (page === 1) {
    permanentRedirect('/fotos');
  }
  const result = await findPublishedAlbums(page);
  if (page > result.totalPages) {
    notFound();
  }
  return <AlbumsIndex result={result} />;
}
