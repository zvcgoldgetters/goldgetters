import { formatPhotoCount } from '@/lib/text-formatting';
import { nl } from '@/lib/i18n/nl';
import { formatDate } from '@/lib/date-formatting';
import {
  GoldgettersCard,
  GoldgettersCardContent,
  CardLink,
} from '@/components/goldgetters/design/card';
import { GoldgettersGrid } from '@/components/goldgetters/layout/grid';
import { GoldgettersToolbar } from '@/components/goldgetters/layout/toolbar';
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
        <GoldgettersGrid
          columns={albums.length === 1 ? 'one' : 'three'}
          gap="lg"
          width={albums.length === 1 ? 'narrow' : 'default'}
        >
          {albums.map((album) => {
            const albumDate = formatDate(album.eventDate, {
              day: 'numeric',
              month: 'short',
              year: 'numeric',
            });

            return (
              <CardLink key={album.id} href={`/fotos/${album.slug}`}>
                <GoldgettersCard interactive>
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
                  <GoldgettersCardContent>
                    <DisplayTitle asChild size="panel">
                      <h3>{album.title}</h3>
                    </DisplayTitle>
                    <GoldgettersToolbar>
                      {albumDate ? <MonoText>{albumDate}</MonoText> : null}
                      <MonoText>{formatPhotoCount(album.photoCount)}</MonoText>
                    </GoldgettersToolbar>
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
