import Link from 'next/link';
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
  GoldText,
  SectionLabel,
} from '@/components/goldgetters/design/typography';
import { GoldgettersContainer } from '@/components/goldgetters/layout/container';
import { GoldgettersGrid } from '@/components/goldgetters/layout/grid';
import { GoldgettersStack } from '@/components/goldgetters/layout/stack';
import { GoldgettersStage } from '@/components/goldgetters/layout/stage';
import {
  GoldgettersToolbar,
  GoldgettersToolbarGroup,
} from '@/components/goldgetters/layout/toolbar';
import type { PublicNewsListing } from './list-data';

function formatPublishedDate(value: string | null): string | null {
  if (!value || !Number.isFinite(Date.parse(value))) {
    return null;
  }

  return new Intl.DateTimeFormat('nl-BE', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'Europe/Brussels',
  }).format(new Date(value));
}

function formatArticleCount(count: number): string {
  return count === 1 ? '1 bericht' : `${count} berichten`;
}

const SECOND_PAGE = 2;

function FeaturedArticle({
  article,
}: {
  article: PublicNewsListing['articles'][number];
}) {
  const formattedDate = formatPublishedDate(article.publishedAt);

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
                  <BodyText size="detail" tone="muted">
                    <time dateTime={article.publishedAt ?? undefined}>
                      {formattedDate}
                    </time>
                  </BodyText>
                ) : null}
                <BodyText size="detail" tone="muted">
                  {article.readingTimeMinutes} min
                </BodyText>
              </GoldgettersToolbarGroup>
              <DisplayTitle asChild size="panel">
                <h2>{article.title}</h2>
              </DisplayTitle>
              {article.excerpt ? (
                <BodyText measure="prose" size="detail" tone="muted">
                  {article.excerpt}
                </BodyText>
              ) : null}
              <GoldgettersToolbar>
                <span />
                <GoldgettersButton asChild tone="primary">
                  <Link href={`/nieuws/${encodeURIComponent(article.slug)}`}>
                    Lees verslag →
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
  const formattedDate = formatPublishedDate(article.publishedAt);

  return (
    <li>
      <GoldgettersCard variant="featureCard">
        <article>
          <MediaSpotlight
            fallbackLabel="ZVC"
            image={article.image}
            sizes="(max-width: 768px) 100vw, (max-width: 1024px) 50vw, 33vw"
            variant="card"
          />
          <GoldgettersCardContent spacing="compact">
            <GoldgettersStack gap="sm">
              <GoldgettersToolbarGroup>
                {formattedDate ? (
                  <BodyText size="detail" tone="muted">
                    <time dateTime={article.publishedAt ?? undefined}>
                      {formattedDate}
                    </time>
                  </BodyText>
                ) : null}
              </GoldgettersToolbarGroup>
              <DisplayTitle asChild size="detail">
                <h2>{article.title}</h2>
              </DisplayTitle>
              {article.excerpt ? (
                <BodyText clamp="two" size="detail" tone="muted">
                  {article.excerpt}
                </BodyText>
              ) : null}
              <GoldgettersToolbar>
                <BodyText size="detail" tone="muted">
                  {article.readingTimeMinutes} min
                </BodyText>
                <Link href={`/nieuws/${encodeURIComponent(article.slug)}`}>
                  Lees meer →
                </Link>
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
      <GoldgettersContainer spacing="md">
        <GoldgettersStack gap="lg">
          <GoldgettersStack gap="md" maxWidth="intro">
            <GoldgettersToolbarGroup>
              <SectionLabel>Clubnieuws &amp; Verslagen</SectionLabel>
              {totalArticles > 0 ? (
                <GoldgettersBadge tone="gold">
                  {formatArticleCount(totalArticles)}
                </GoldgettersBadge>
              ) : null}
            </GoldgettersToolbarGroup>
            <DisplayTitle asChild size="intro">
              <h1>
                Nieuws &amp; <GoldText>Verslagen</GoldText>.
              </h1>
            </DisplayTitle>
            <BodyText tone="muted">
              Wedstrijdverslagen, clubaankondigingen en updates uit de
              kleedkamer van ZVC Goldgetters.
            </BodyText>
          </GoldgettersStack>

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
                    <GoldgettersButton asChild tone="control">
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
                <BodyText size="detail" tone="muted">
                  Pagina {currentPage} van {totalPages}
                </BodyText>
                <div>
                  {currentPage < totalPages ? (
                    <GoldgettersButton asChild tone="control">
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
