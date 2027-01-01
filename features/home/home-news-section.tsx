import { nl } from '@/lib/i18n/nl';
import { formatDate } from '@/lib/date-formatting';
import {
  GoldgettersCard,
  GoldgettersCardContent,
  CardLink,
} from '@/components/goldgetters/design/card';
import { GoldgettersGrid } from '@/components/goldgetters/layout/grid';
import { MediaFrame } from '@/components/goldgetters/design/media-frame';
import {
  SectionBand,
  SectionHeader,
  SectionLink,
} from '@/components/goldgetters/design/section';
import {
  BodyText,
  DisplayTitle,
  MonoText,
} from '@/components/goldgetters/design/typography';
import type { HomePageData } from './home-selectors';

export function HomeNewsSection({ news }: Pick<HomePageData, 'news'>) {
  const copy = nl.frontend.home.news;

  return (
    <SectionBand headingId="home-news-heading" tone="subtle">
      <SectionHeader
        headingId="home-news-heading"
        label={copy.label}
        title={copy.title}
        action={<SectionLink href="/nieuws">{copy.cta}</SectionLink>}
      />

      {news.length > 0 ? (
        <GoldgettersGrid
          columns={news.length === 1 ? 'one' : 'three'}
          gap="lg"
          width={news.length === 1 ? 'narrow' : 'default'}
        >
          {news.map((article) => {
            const publishedLabel = article.publishedAt
              ? formatDate(article.publishedAt, {
                  day: 'numeric',
                  month: 'short',
                  year: 'numeric',
                })
              : null;

            return (
              <CardLink key={article.id} href={`/nieuws/${article.slug}`}>
                <GoldgettersCard interactive>
                  <MediaFrame
                    variant="video"
                    image={article.image}
                    fallbackLabel="ZG"
                    sizes={
                      news.length === 1
                        ? '(max-width: 768px) 100vw, 576px'
                        : '(max-width: 768px) 100vw, 33vw'
                    }
                  />
                  <GoldgettersCardContent>
                    {publishedLabel ? (
                      <MonoText>{publishedLabel}</MonoText>
                    ) : null}
                    <DisplayTitle asChild size="panel">
                      <h3>{article.title}</h3>
                    </DisplayTitle>
                    {article.excerpt ? (
                      <BodyText size="compact" clamp="two">
                        {article.excerpt}
                      </BodyText>
                    ) : null}
                  </GoldgettersCardContent>
                </GoldgettersCard>
              </CardLink>
            );
          })}
        </GoldgettersGrid>
      ) : (
        <BodyText size="base" tone="muted">
          {copy.emptyBody}
        </BodyText>
      )}
    </SectionBand>
  );
}
