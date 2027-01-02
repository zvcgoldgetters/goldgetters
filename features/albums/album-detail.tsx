'use client';

import { useState } from 'react';
import { Images } from 'lucide-react';
import { GoldgettersBadge } from '@/components/goldgetters/design/badge';
import {
  GoldgettersCard,
  GoldgettersCardContent,
} from '@/components/goldgetters/design/card';
import {
  AlbumLightbox,
  type LightboxItem,
} from '@/components/goldgetters/design/lightbox';
import { MediaFrame } from '@/components/goldgetters/design/media-frame';
import { GoldgettersButton } from '@/components/goldgetters/design/button';
import {
  BodyText,
  DisplayTitle,
  MonoText,
} from '@/components/goldgetters/design/typography';
import { GoldgettersContainer } from '@/components/goldgetters/layout/container';
import { GoldgettersGrid } from '@/components/goldgetters/layout/grid';
import { GoldgettersBreadcrumb } from '@/components/goldgetters/design/breadcrumb';
import { GoldgettersStack } from '@/components/goldgetters/layout/stack';
import { GoldgettersStage } from '@/components/goldgetters/layout/stage';
import { GoldgettersToolbarGroup } from '@/components/goldgetters/layout/toolbar';
import { formatDate } from '@/lib/date-formatting';
import type { PublicAlbumDetail } from './data';

type AlbumDetailProps = {
  album: PublicAlbumDetail;
};

export function AlbumDetail({ album }: AlbumDetailProps) {
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const [photoTrigger, setPhotoTrigger] = useState<HTMLButtonElement | null>(
    null,
  );
  const dateLabel = formatDate(album.eventDate, { dateStyle: 'long' });

  const lightboxItems: LightboxItem[] = album.photos.map((photo) => ({
    id: photo.id,
    src: photo.fullSrc,
    alt: photo.alt,
  }));

  return (
    <GoldgettersStage>
      <GoldgettersContainer spacing="sm" width="editorial">
        <GoldgettersStack gap="xl">
          <GoldgettersBreadcrumb
            parentHref="/fotos"
            parentLabel="Foto's & Albums."
            currentLabel={album.title}
          />
          <GoldgettersStack gap="md">
            <GoldgettersToolbarGroup>
              {album.seasonLabel ? (
                <GoldgettersBadge tone="gold">
                  {album.seasonLabel}
                </GoldgettersBadge>
              ) : null}
              {dateLabel && album.eventDate ? (
                <MonoText>
                  <time dateTime={album.eventDate}>{dateLabel}</time>
                </MonoText>
              ) : null}
              <GoldgettersToolbarGroup>
                <Images size={15} aria-hidden="true" />
                <MonoText>
                  {album.photoCount === 1
                    ? '1 foto'
                    : `${album.photoCount} foto's`}
                </MonoText>
              </GoldgettersToolbarGroup>
            </GoldgettersToolbarGroup>
            <DisplayTitle asChild size="intro">
              <h1>{album.title}</h1>
            </DisplayTitle>
            {album.photographer ? (
              <BodyText size="detail" tone="muted">
                Foto&apos;s door {album.photographer}
              </BodyText>
            ) : null}
          </GoldgettersStack>

          {album.photos.length > 0 ? (
            <GoldgettersGrid columns="three" gap="md">
              {album.photos.map((photo, index) => (
                <GoldgettersButton
                  tone="photo"
                  type="button"
                  key={photo.id}
                  aria-label={`Open foto ${index + 1} van ${album.photos.length}: ${photo.alt}`}
                  onClick={(event) => {
                    setPhotoTrigger(event.currentTarget);
                    setActiveIndex(index);
                  }}
                >
                  <MediaFrame
                    variant="thumbnail"
                    image={{ src: photo.src, alt: photo.alt }}
                    fallbackLabel="ZVC"
                    sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
                    preload={index === 0}
                  />
                </GoldgettersButton>
              ))}
            </GoldgettersGrid>
          ) : (
            <GoldgettersCard>
              <GoldgettersCardContent>
                <BodyText role="status" size="base" tone="muted">
                  Dit album bevat nog geen zichtbare foto&apos;s.
                </BodyText>
              </GoldgettersCardContent>
            </GoldgettersCard>
          )}
        </GoldgettersStack>
      </GoldgettersContainer>

      <AlbumLightbox
        albumTitle={album.title}
        items={lightboxItems}
        activeIndex={activeIndex}
        returnFocusTarget={photoTrigger}
        onClose={() => setActiveIndex(null)}
        onChangeIndex={setActiveIndex}
      />
    </GoldgettersStage>
  );
}
