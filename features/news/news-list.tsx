import Link from 'next/link';
import { ArrowRight, Rss } from 'lucide-react';
import { GoldgettersBadge } from '@/components/goldgetters/design/badge';
import { GoldgettersButton } from '@/components/goldgetters/design/button';
import {
  GoldgettersCard,
  GoldgettersCardContent,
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
import { GoldgettersStack } from '@/components/goldgetters/layout/stack';
import { GoldgettersStage } from '@/components/goldgetters/layout/stage';
import { formatDate } from '@/lib/date-formatting';
import {
  GoldgettersToolbar,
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
      <GoldgettersCard variant="featured">
        <GoldgettersGrid
          asChild
          columns="featuredSplit"
          gap="none"
          minHeight="feature"
        >
          <article>
            <MediaSpotlight fallbackLabel="ZVC" image={article.image} preload />
            <GoldgettersCardContent spacing="featured">
              <GoldgettersToolbarGroup>
                <GoldgettersBadge tone="gold">Uitgelicht</GoldgettersBadge>
                {formattedDate ? (
                  <MonoText className="text-brand-muted">
                    <time dateTime={article.publishedAt ?? undefined}>
                      {formattedDate}
                    </time>
                  </MonoText>
                ) : null}
                <MonoText className="text-brand-muted">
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
              <GoldgettersToolbar className="border-t border-brand-border pt-4">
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
      <GoldgettersCard variant="outlined">
        <article className="flex h-full flex-col">
          <MediaSpotlight
            fallbackLabel="ZVC"
            image={article.image}
            sizes="(max-width: 768px) 100vw, (max-width: 1024px) 50vw, 33vw"
            variant="card"
          />
          <GoldgettersCardContent
            className="flex flex-1 flex-col"
            spacing="compact"
          >
            <GoldgettersStack className="flex-1 justify-between" gap="sm">
              <GoldgettersToolbarGroup>
                {formattedDate ? (
                  <MonoText className="text-brand-muted">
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
              <GoldgettersToolbar className="border-t border-brand-border pt-3">
                <MonoText className="text-brand-muted">
                  {article.readingTimeMinutes} min
                </MonoText>
                <InlineActionLink asChild>
                  <Link href={`/nieuws/${encodeURIComponent(article.slug)}`}>
                    Lees meer <ArrowRight aria-hidden="true" size={14} />
                  </Link>
                </InlineActionLink>
              </GoldgettersToolbar>
            </GoldgettersStack>
          </GoldgettersCardContent>
        </article>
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
  return (
    <GoldgettersStage variant="spotlight">
      <GoldgettersContainer spacing="sm" width="editorial">
        <GoldgettersStack gap="lg">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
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
            <GoldgettersButton
              asChild
              className="shrink-0 self-start sm:self-center"
              tone="control"
            >
              <a href="/rss.xml">
                <Rss aria-hidden="true" size={16} />
                RSS-feed
              </a>
            </GoldgettersButton>
          </div>

          {articles.length === 0 ? (
            <GoldgettersCard>
              <GoldgettersCardContent>
                <BodyText size="base" tone="muted">
                  Er zijn momenteel geen nieuwsberichten gepubliceerd.
                </BodyText>
              </GoldgettersCardContent>
            </GoldgettersCard>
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

          {totalPages > 1 ? (
            <nav aria-label="Paginatie nieuwsberichten">
              <GoldgettersToolbar>
                <div>
                  {currentPage > 1 ? (
                    <GoldgettersButton asChild tone="secondary">
                      <Link
                        aria-label="Vorige pagina met nieuwsberichten"
                        href={
                          currentPage === SECOND_PAGE
                            ? '/nieuws'
                            : `/nieuws/pagina/${currentPage - 1}`
                        }
                      >
                        Vorige pagina
                      </Link>
                    </GoldgettersButton>
                  ) : null}
                </div>
                <MonoText className="text-brand-muted">
                  Pagina {currentPage} van {totalPages}
                </MonoText>
                <div>
                  {currentPage < totalPages ? (
                    <GoldgettersButton asChild tone="secondary">
                      <Link
                        aria-label="Volgende pagina met nieuwsberichten"
                        href={`/nieuws/pagina/${currentPage + 1}`}
                      >
                        Volgende pagina
                      </Link>
                    </GoldgettersButton>
                  ) : null}
                </div>
              </GoldgettersToolbar>
            </nav>
          ) : null}
        </GoldgettersStack>
      </GoldgettersContainer>
    </GoldgettersStage>
  );
}
