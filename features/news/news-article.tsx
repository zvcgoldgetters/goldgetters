import Link from 'next/link';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import {
  GoldgettersCard,
  GoldgettersCardContent,
} from '@/components/goldgetters/design/card';
import { CopyLinkButton } from '@/components/goldgetters/design/copy-link-button';
import { MediaFrame } from '@/components/goldgetters/design/media-frame';
import {
  BackLink,
  BodyText,
  DisplayTitle,
  EditorialDivider,
  InlineActionLink,
  MonoText,
} from '@/components/goldgetters/design/typography';
import { GoldgettersContainer } from '@/components/goldgetters/layout/container';
import { GoldgettersGrid } from '@/components/goldgetters/layout/grid';
import { GoldgettersStack } from '@/components/goldgetters/layout/stack';
import { GoldgettersStage } from '@/components/goldgetters/layout/stage';
import {
  GoldgettersToolbar,
  GoldgettersToolbarGroup,
} from '@/components/goldgetters/layout/toolbar';
import type { PublicNewsArticle, PublicNewsRelatedSummary } from './data';
import { LexicalRichText } from './lexical';

function formatPublishedDate(value: string | null): string | null {
  if (!value || !Number.isFinite(Date.parse(value))) {
    return null;
  }
  return new Intl.DateTimeFormat('nl-BE', {
    dateStyle: 'long',
    timeZone: 'Europe/Brussels',
  }).format(new Date(value));
}

export function NewsArticle({
  article,
  relatedArticles = [],
}: {
  article: PublicNewsArticle;
  relatedArticles?: PublicNewsRelatedSummary[];
}) {
  const formattedDate = formatPublishedDate(article.publishedAt);

  return (
    <GoldgettersStage>
      <GoldgettersContainer spacing="sm" width="article">
        <GoldgettersStack gap="xl">
          <article>
            <GoldgettersStack gap="xl">
              <GoldgettersStack gap="md">
                <div>
                  <BackLink asChild>
                    <Link href="/nieuws">
                      <ArrowLeft size={16} aria-hidden="true" />
                      Terug naar nieuwsoverzicht
                    </Link>
                  </BackLink>
                </div>

                <GoldgettersToolbarGroup>
                  {formattedDate ? (
                    <MonoText>
                      <time dateTime={article.publishedAt ?? undefined}>
                        {formattedDate}
                      </time>
                    </MonoText>
                  ) : null}
                  <MonoText>{article.readingTimeMinutes} min leestijd</MonoText>
                </GoldgettersToolbarGroup>

                <DisplayTitle asChild size="intro">
                  <h1>{article.title}</h1>
                </DisplayTitle>

                <EditorialDivider>
                  <GoldgettersToolbar>
                    <GoldgettersToolbarGroup>
                      <MediaFrame
                        variant="crestSmall"
                        alt="ZVC Goldgetters"
                        fallbackLabel="ZVC"
                      />
                      <BodyText size="detail" tone="muted">
                        {article.authorName ?? 'ZVC Goldgetters'}
                      </BodyText>
                    </GoldgettersToolbarGroup>
                    <CopyLinkButton />
                  </GoldgettersToolbar>
                </EditorialDivider>
              </GoldgettersStack>

              {article.image ? (
                <figure>
                  <GoldgettersStack gap="sm">
                    <MediaFrame
                      variant="video"
                      rounded="xl"
                      src={article.image.src}
                      alt={article.image.alt}
                      loading="eager"
                    />
                    {article.image.alt !== article.title ? (
                      <figcaption>
                        <BodyText size="detail" tone="muted">
                          {article.image.alt}
                        </BodyText>
                      </figcaption>
                    ) : null}
                  </GoldgettersStack>
                </figure>
              ) : null}

              <LexicalRichText content={article.body} />
            </GoldgettersStack>
          </article>

          {relatedArticles.length > 0 ? (
            <EditorialDivider>
              <GoldgettersStack gap="lg">
                <GoldgettersToolbar>
                  <DisplayTitle size="callout">Lees ook</DisplayTitle>
                  <InlineActionLink asChild>
                    <Link href="/nieuws">
                      Alle berichten
                      <ArrowRight size={15} aria-hidden="true" />
                    </Link>
                  </InlineActionLink>
                </GoldgettersToolbar>

                <GoldgettersGrid columns="twoSm" gap="lg">
                  {relatedArticles.map((related) => {
                    const relatedDate = formatPublishedDate(
                      related.publishedAt,
                    );
                    return (
                      <article key={related.id}>
                        <GoldgettersCard variant="outlined">
                          <GoldgettersCardContent>
                            <GoldgettersStack gap="sm">
                              {relatedDate ? (
                                <MonoText>
                                  <time
                                    dateTime={related.publishedAt ?? undefined}
                                  >
                                    {relatedDate}
                                  </time>
                                </MonoText>
                              ) : null}
                              <DisplayTitle asChild size="panel">
                                <h3>
                                  <Link href={`/nieuws/${related.slug}`}>
                                    {related.title}
                                  </Link>
                                </h3>
                              </DisplayTitle>
                              {related.excerpt ? (
                                <BodyText size="detail" tone="muted">
                                  {related.excerpt}
                                </BodyText>
                              ) : null}
                            </GoldgettersStack>
                          </GoldgettersCardContent>
                        </GoldgettersCard>
                      </article>
                    );
                  })}
                </GoldgettersGrid>
              </GoldgettersStack>
            </EditorialDivider>
          ) : null}
        </GoldgettersStack>
      </GoldgettersContainer>
    </GoldgettersStage>
  );
}
