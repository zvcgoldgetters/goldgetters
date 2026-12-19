import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import {
  findPublishedNewsBySlug,
  findRelatedPublishedNews,
} from '@/features/news/data';
import { NewsArticle } from '@/features/news/news-article';

export const revalidate = 3600;

type NewsDetailPageProps = {
  params: Promise<{ slug: string }>;
};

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
    alternates: {
      canonical: canonicalPath,
    },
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
