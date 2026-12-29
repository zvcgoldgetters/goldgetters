import { nl } from '@/lib/i18n/nl';
import { formatDate } from '@/lib/date-formatting';
import { GoldgettersCard } from '@/components/goldgetters/design/card';
import {
  ContentCardBody,
  ContentCardLink,
  ContentGrid,
  ContentMetaRow,
} from '@/components/goldgetters/design/content-grid';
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

function formatPhotoCount(count: number): string {
  const copy = nl.frontend.home.albums;
  return `${count} ${count === 1 ? copy.photoSingular : copy.photoPlural}`;
}

export function HomeAlbumsSection({ albums }: Pick<HomePageData, 'albums'>) {
  const copy = nl.frontend.home.albums;

  return (
    <SectionBand headingId="home-albums-heading">
      <SectionHeader
        headingId="home-albums-heading"
        label={copy.label}
        title={copy.title}
        action={<SectionLink href="/fotos">{copy.cta}</SectionLink>}
      />

      {albums.length > 0 ? (
        <ContentGrid single={albums.length === 1}>
          {albums.map((album) => {
            const albumDate = formatDate(album.eventDate, {
              day: 'numeric',
              month: 'short',
              year: 'numeric',
            });

            return (
              <ContentCardLink key={album.id} href={`/fotos/${album.slug}`}>
                <GoldgettersCard variant="flush" interactive>
                  <MediaFrame
                    variant="video"
                    image={album.coverImage}
                    fallbackLabel="ZG"
                    sizes={
                      albums.length === 1
                        ? '(max-width: 768px) 100vw, 576px'
                        : '(max-width: 768px) 100vw, 33vw'
                    }
                  />
                  <ContentCardBody>
                    <DisplayTitle asChild size="detail">
                      <h3>{album.title}</h3>
                    </DisplayTitle>
                    <ContentMetaRow>
                      {albumDate ? <MonoText>{albumDate}</MonoText> : null}
                      <MonoText>{formatPhotoCount(album.photoCount)}</MonoText>
                    </ContentMetaRow>
                  </ContentCardBody>
                </GoldgettersCard>
              </ContentCardLink>
            );
          })}
        </ContentGrid>
      ) : (
        <BodyText size="base" tone="muted">
          {copy.emptyBody}
        </BodyText>
      )}
    </SectionBand>
  );
}
