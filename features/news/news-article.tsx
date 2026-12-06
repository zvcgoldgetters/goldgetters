import Link from 'next/link';
import { GoldgettersCard } from '@/components/goldgetters/design/card';
import { DisplayTitle } from '@/components/goldgetters/design/typography';
import { GoldgettersContainer } from '@/components/goldgetters/layout/container';
import { GoldgettersStack } from '@/components/goldgetters/layout/stack';
import { GoldgettersStage } from '@/components/goldgetters/layout/stage';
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
          <div>
            <Link
              href="/nieuws"
              className="text-sm font-medium text-brand-ink/70 underline-offset-4 hover:text-brand-ink hover:underline"
            >
              &larr; Terug naar nieuws
            </Link>
          </div>

          <GoldgettersCard>
            <article className="space-y-6">
              <header className="space-y-3 border-b border-brand-border pb-5">
                <DisplayTitle asChild size="intro">
                  <h1>{article.title}</h1>
                </DisplayTitle>
                {(formattedDate ?? article.authorName) ? (
                  <p className="text-sm text-brand-ink/70">
                    {formattedDate ? (
                      <time dateTime={article.publishedAt ?? undefined}>
                        {formattedDate}
                      </time>
                    ) : null}
                    {formattedDate && article.authorName ? ' · ' : null}
                    {article.authorName}
                  </p>
                ) : null}
              </header>

              <LexicalRichText content={article.body} />
            </article>
          </GoldgettersCard>
        </GoldgettersStack>
      </GoldgettersContainer>
    </GoldgettersStage>
  );
}
