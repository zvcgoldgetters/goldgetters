import Link from 'next/link';
import {
  GoldgettersCard,
  GoldgettersCardContent,
  GoldgettersCardHeader,
} from '@/components/goldgetters/design/card';
import {
  BodyText,
  DisplayTitle,
} from '@/components/goldgetters/design/typography';
import { GoldgettersContainer } from '@/components/goldgetters/layout/container';
import { GoldgettersStack } from '@/components/goldgetters/layout/stack';
import { GoldgettersStage } from '@/components/goldgetters/layout/stage';
import { Separator } from '@/components/ui/separator';
import type { PublicNewsArticle } from './data';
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

export function NewsArticle({ article }: { article: PublicNewsArticle }) {
  const formattedDate = formatPublishedDate(article.publishedAt);

  return (
    <GoldgettersStage variant="spotlight">
      <GoldgettersContainer spacing="md">
        <GoldgettersStack gap="lg">
          <BodyText size="base" tone="muted">
            <Link href="/nieuws">&larr; Terug naar nieuws</Link>
          </BodyText>

          <GoldgettersCard>
            <article>
              <GoldgettersCardHeader>
                <GoldgettersStack gap="md">
                  <DisplayTitle asChild size="intro">
                    <h1>{article.title}</h1>
                  </DisplayTitle>
                  {(formattedDate ?? article.authorName) ? (
                    <BodyText size="base" tone="muted">
                      {formattedDate ? (
                        <time dateTime={article.publishedAt ?? undefined}>
                          {formattedDate}
                        </time>
                      ) : null}
                      {formattedDate && article.authorName ? ' · ' : null}
                      {article.authorName}
                    </BodyText>
                  ) : null}
                  <Separator />
                </GoldgettersStack>
              </GoldgettersCardHeader>

              <GoldgettersCardContent>
                <LexicalRichText content={article.body} />
              </GoldgettersCardContent>
            </article>
          </GoldgettersCard>
        </GoldgettersStack>
      </GoldgettersContainer>
    </GoldgettersStage>
  );
}
