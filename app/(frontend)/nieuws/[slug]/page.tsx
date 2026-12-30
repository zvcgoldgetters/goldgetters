import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import {
  findPublishedNewsBySlug,
  findRelatedPublishedNews,
  listPublishedNewsSlugs,
} from '@/features/news/data';
import { NewsArticle } from '@/features/news/news-article';
import { buildPageAlternates } from '@/features/seo/metadata';

export const revalidate = 3600;
export const dynamicParams = true;

type NewsDetailPageProps = {
  params: Promise<{ slug: string }>;
};

export async function generateStaticParams(): Promise<{ slug: string }[]> {
  const slugs = await listPublishedNewsSlugs();
  return slugs.map((slug) => ({ slug }));
}

export async function generateMetadata({
  params,
}: NewsDetailPageProps): Promise<Metadata> {
  const { slug } = await params;
  const article = await findPublishedNewsBySlug(slug);
  if (!article) {
    return {
      title: 'Nieuwsartikel niet gevonden',
    };
  }
  const canonicalPath = `/nieuws/${encodeURIComponent(article.slug)}`;
  return {
    title: article.title,
    alternates: buildPageAlternates(canonicalPath),
    openGraph: {
      type: 'article',
      locale: 'nl_BE',
      siteName: 'ZVC Goldgetters',
      title: `${article.title} | ZVC Goldgetters`,
      url: canonicalPath,
      ...(article.publishedAt ? { publishedTime: article.publishedAt } : {}),
    },
  };
}

export default async function NewsDetailPage({ params }: NewsDetailPageProps) {
  const { slug } = await params;
  const article = await findPublishedNewsBySlug(slug);
  if (!article) {
    notFound();
  }
  const relatedArticles = await findRelatedPublishedNews(article.slug);
  return <NewsArticle article={article} relatedArticles={relatedArticles} />;
}
