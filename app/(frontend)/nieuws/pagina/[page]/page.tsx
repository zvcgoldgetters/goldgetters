import type { Metadata } from 'next';
import { notFound, permanentRedirect } from 'next/navigation';
import {
  listPublishedNews,
  listPublishedNewsPageParams,
} from '@/features/news/list-data';
import { NewsList } from '@/features/news/news-list';
import { buildPageMetadata } from '@/lib/seo';

export const dynamicParams = true;
export const revalidate = 3600;

type NieuwsPaginaPageProps = {
  params: Promise<{ page: string }>;
};

function parseStrictPageNumber(raw: string): number | null {
  if (!/^[1-9]\d*$/.test(raw)) {
    return null;
  }

  const value = Number(raw);
  return Number.isSafeInteger(value) ? value : null;
}

export async function generateStaticParams(): Promise<{ page: string }[]> {
  const pages = await listPublishedNewsPageParams();
  return pages.map((page) => ({ page }));
}

export async function generateMetadata({
  params,
}: NieuwsPaginaPageProps): Promise<Metadata> {
  const { page } = await params;
  const pageNumber = parseStrictPageNumber(page);

  if (pageNumber === null) {
    return buildPageMetadata({
      title: 'Nieuws',
      path: '/nieuws',
    });
  }

  return buildPageMetadata({
    title: `Nieuws – Pagina ${pageNumber}`,
    path: pageNumber === 1 ? '/nieuws' : `/nieuws/pagina/${pageNumber}`,
  });
}

export default async function NieuwsPaginaPage({
  params,
}: NieuwsPaginaPageProps) {
  const { page } = await params;
  const pageNumber = parseStrictPageNumber(page);

  if (pageNumber === null) {
    notFound();
  }

  if (pageNumber === 1) {
    permanentRedirect('/nieuws');
  }

  const listing = await listPublishedNews(pageNumber);

  if (pageNumber > listing.totalPages) {
    notFound();
  }

  return <NewsList {...listing} />;
}
