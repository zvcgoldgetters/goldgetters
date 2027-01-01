import { Empty, EmptyDescription } from '@/components/ui/empty';
import { PagePagination } from '@/components/goldgetters/layout/page-pagination';
import Link from 'next/link';
import { ArrowRight, Rss } from 'lucide-react';
import { GoldgettersBadge } from '@/components/goldgetters/design/badge';
import { GoldgettersButton } from '@/components/goldgetters/design/button';
import {
  GoldgettersCard,
  GoldgettersCardContent,
  GoldgettersCardFooter,
} from '@/components/goldgetters/design/card';
import { MediaSpotlight } from '@/components/goldgetters/design/media-spotlight';
import {
  BodyText,
  DisplayTitle,
  InlineActionLink,
  MonoText,
} from '@/components/goldgetters/design/typography';
import { GoldgettersContainer } from '@/components/goldgetters/layout/container';
import { GoldgettersGrid } from '@/components/goldgetters/layout/grid';
import { GoldgettersBreadcrumb } from '@/components/goldgetters/design/breadcrumb';
import { GoldgettersStack } from '@/components/goldgetters/layout/stack';
import { GoldgettersStage } from '@/components/goldgetters/layout/stage';
import { formatDate } from '@/lib/date-formatting';
import {
  GoldgettersToolbar,
  GoldgettersResponsiveRow,
  GoldgettersToolbarGroup,
} from '@/components/goldgetters/layout/toolbar';
import type { PublicNewsListing } from './list-data';

function formatArticleCount(count: number): string {
  return count === 1 ? '1 bericht' : `${count} berichten`;
}

const SECOND_PAGE = 2;

function FeaturedArticle({
  article,
}: {
  article: PublicNewsListing['articles'][number];
}) {
  const formattedDate = formatDate(article.publishedAt, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });

  return (
    <li>
      <GoldgettersCard variant="warm">
        <GoldgettersGrid
          asChild
          columns="featuredSplit"
          gap="none"
          minHeight="feature"
        >
          <article>
            <MediaSpotlight fallbackLabel="ZVC" image={article.image} preload />
            <GoldgettersCardContent>
              <GoldgettersToolbarGroup>
                <GoldgettersBadge tone="gold">Uitgelicht</GoldgettersBadge>
                {formattedDate ? (
                  <MonoText tone="muted">
                    <time dateTime={article.publishedAt ?? undefined}>
                      {formattedDate}
                    </time>
                  </MonoText>
                ) : null}
                <MonoText tone="muted">
                  {article.readingTimeMinutes} min
                </MonoText>
              </GoldgettersToolbarGroup>
              <DisplayTitle asChild size="callout">
                <h2>{article.title}</h2>
              </DisplayTitle>
              {article.excerpt ? (
                <BodyText measure="prose" size="detail" tone="muted">
                  {article.excerpt}
                </BodyText>
              ) : null}
              <GoldgettersToolbar divider="md">
                <span />
                <GoldgettersButton asChild tone="primary">
                  <Link href={`/nieuws/${encodeURIComponent(article.slug)}`}>
                    Lees verslag <ArrowRight aria-hidden="true" size={16} />
                  </Link>
                </GoldgettersButton>
              </GoldgettersToolbar>
            </GoldgettersCardContent>
          </article>
        </GoldgettersGrid>
      </GoldgettersCard>
    </li>
  );
}

function NewsArticleCard({
  article,
}: {
  article: PublicNewsListing['articles'][number];
}) {
  const formattedDate = formatDate(article.publishedAt, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });

  return (
    <li>
      <GoldgettersCard>
        <MediaSpotlight
          fallbackLabel="ZVC"
          image={article.image}
          sizes="(max-width: 768px) 100vw, (max-width: 1024px) 50vw, 33vw"
          variant="card"
        />
        <GoldgettersCardContent>
          <GoldgettersToolbarGroup>
            {formattedDate ? (
              <MonoText tone="muted">
                <time dateTime={article.publishedAt ?? undefined}>
                  {formattedDate}
                </time>
              </MonoText>
            ) : null}
          </GoldgettersToolbarGroup>
          <DisplayTitle asChild size="panel">
            <h2>{article.title}</h2>
          </DisplayTitle>
          {article.excerpt ? (
            <BodyText clamp="two" size="detail" tone="muted">
              {article.excerpt}
            </BodyText>
          ) : null}
          <GoldgettersCardFooter>
            <MonoText tone="muted">{article.readingTimeMinutes} min</MonoText>
            <InlineActionLink asChild>
              <Link href={`/nieuws/${encodeURIComponent(article.slug)}`}>
                Lees meer <ArrowRight aria-hidden="true" size={14} />
              </Link>
            </InlineActionLink>
          </GoldgettersCardFooter>
        </GoldgettersCardContent>
      </GoldgettersCard>
    </li>
  );
}

export function NewsList({
  articles,
  currentPage,
  totalPages,
  totalArticles,
}: PublicNewsListing) {
  const previousPageHref =
    currentPage === SECOND_PAGE
      ? '/nieuws'
      : `/nieuws/pagina/${currentPage - 1}`;
  return (
    <GoldgettersStage variant="spotlight">
      <GoldgettersContainer spacing="sm" width="editorial">
        <GoldgettersStack gap="lg">
          {currentPage > 1 ? (
            <GoldgettersBreadcrumb
              parentHref="/nieuws"
              parentLabel="Nieuws & Verslagen."
              currentLabel={`Pagina ${currentPage}`}
            />
          ) : null}
          <GoldgettersResponsiveRow>
            <GoldgettersStack gap="md" maxWidth="intro">
              <GoldgettersToolbarGroup>
                <GoldgettersBadge tone="gold">
                  Clubnieuws &amp; Verslagen
                </GoldgettersBadge>
                {totalArticles > 0 ? (
                  <MonoText>{formatArticleCount(totalArticles)}</MonoText>
                ) : null}
              </GoldgettersToolbarGroup>
              <DisplayTitle asChild size="intro">
                <h1>Nieuws &amp; Verslagen.</h1>
              </DisplayTitle>
              <BodyText tone="muted">
                Wedstrijdverslagen, clubaankondigingen en updates uit de
                kleedkamer van ZVC Goldgetters.
              </BodyText>
            </GoldgettersStack>
            <GoldgettersButton asChild tone="secondary">
              <a href="/rss.xml">
                <Rss aria-hidden="true" size={16} />
                RSS-feed
              </a>
            </GoldgettersButton>
          </GoldgettersResponsiveRow>

          {articles.length === 0 ? (
            <Empty>
              <EmptyDescription role="status">
                Er zijn momenteel geen nieuwsberichten gepubliceerd.
              </EmptyDescription>
            </Empty>
          ) : (
            <GoldgettersStack gap="lg">
              {currentPage === 1 ? (
                <GoldgettersGrid asChild gap="md" listStyle="none">
                  <ul>
                    <FeaturedArticle article={articles[0]} />
                  </ul>
                </GoldgettersGrid>
              ) : null}
              {articles.length > (currentPage === 1 ? 1 : 0) ? (
                <GoldgettersGrid
                  asChild
                  columns="three"
                  gap="md"
                  listStyle="none"
                >
                  <ul>
                    {articles
                      .slice(currentPage === 1 ? 1 : 0)
                      .map((article) => (
                        <NewsArticleCard article={article} key={article.id} />
                      ))}
                  </ul>
                </GoldgettersGrid>
              ) : null}
            </GoldgettersStack>
          )}

          <PagePagination
            label="Paginatie nieuwsberichten"
            page={currentPage}
            totalPages={totalPages}
            previousHref={currentPage > 1 ? previousPageHref : undefined}
            nextHref={
              currentPage < totalPages
                ? `/nieuws/pagina/${currentPage + 1}`
                : undefined
            }
            linkDescription="met nieuwsberichten"
          />
        </GoldgettersStack>
      </GoldgettersContainer>
    </GoldgettersStage>
  );
}
