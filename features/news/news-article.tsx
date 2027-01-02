import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { formatDate } from '@/lib/date-formatting';
import {
  GoldgettersCard,
  GoldgettersCardContent,
} from '@/components/goldgetters/design/card';
import { CopyLinkButton } from '@/components/goldgetters/design/copy-link-button';
import { MediaFrame } from '@/components/goldgetters/design/media-frame';
import {
  BodyText,
  DisplayTitle,
  EditorialDivider,
  InlineActionLink,
  MonoText,
} from '@/components/goldgetters/design/typography';
import { GoldgettersContainer } from '@/components/goldgetters/layout/container';
import { GoldgettersGrid } from '@/components/goldgetters/layout/grid';
import { GoldgettersBreadcrumb } from '@/components/goldgetters/design/breadcrumb';
import { GoldgettersStack } from '@/components/goldgetters/layout/stack';
import { GoldgettersStage } from '@/components/goldgetters/layout/stage';
import {
  GoldgettersToolbar,
  GoldgettersToolbarGroup,
} from '@/components/goldgetters/layout/toolbar';
import type { PublicNewsArticle, PublicNewsRelatedSummary } from './data';
import { LexicalRichText } from './lexical';

export function NewsArticle({
  article,
  relatedArticles = [],
}: {
  article: PublicNewsArticle;
  relatedArticles?: PublicNewsRelatedSummary[];
}) {
  const formattedDate = formatDate(article.publishedAt, { dateStyle: 'long' });

  return (
    <GoldgettersStage>
      <GoldgettersContainer spacing="sm" width="article">
        <GoldgettersStack gap="xl">
          <article>
            <GoldgettersStack gap="xl">
              <GoldgettersStack gap="md">
                <GoldgettersBreadcrumb
                  parentHref="/nieuws"
                  parentLabel="Nieuws & Verslagen."
                  currentLabel={article.title}
                />

                <DisplayTitle asChild size="intro">
                  <h1>{article.title}</h1>
                </DisplayTitle>

                <EditorialDivider>
                  <GoldgettersToolbar>
                    <GoldgettersToolbarGroup>
                      {formattedDate ? (
                        <MonoText>
                          <time dateTime={article.publishedAt ?? undefined}>
                            {formattedDate}
                          </time>
                        </MonoText>
                      ) : null}
                      {formattedDate ? (
                        <MonoText aria-hidden="true">·</MonoText>
                      ) : null}
                      <MonoText>
                        {article.readingTimeMinutes} min leestijd
                      </MonoText>
                      {article.authorName ? (
                        <>
                          <MonoText aria-hidden="true">·</MonoText>
                          <BodyText size="detail" tone="muted">
                            Door {article.authorName}
                          </BodyText>
                        </>
                      ) : null}
                    </GoldgettersToolbarGroup>
                    <CopyLinkButton />
                  </GoldgettersToolbar>
                </EditorialDivider>
              </GoldgettersStack>

              {article.image ? (
                <MediaFrame
                  variant="video"
                  rounded="xl"
                  image={article.image}
                  sizes="(max-width: 1280px) 100vw, 1200px"
                  preload
                />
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
                    const relatedDate = formatDate(related.publishedAt, {
                      dateStyle: 'long',
                    });
                    return (
                      <article key={related.id}>
                        <GoldgettersCard>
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
