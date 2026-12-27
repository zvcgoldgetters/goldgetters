'use client';

import { useId, useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, ArrowRight, Images } from 'lucide-react';
import { GoldgettersBadge } from '@/components/goldgetters/design/badge';
import { GoldgettersButton } from '@/components/goldgetters/design/button';
import {
  GoldgettersCard,
  GoldgettersCardBody,
  GoldgettersCardContent,
  GoldgettersCardFooter,
} from '@/components/goldgetters/design/card';
import {
  FilterTabPanel,
  FilterTabs,
  getFilterTabId,
} from '@/components/goldgetters/design/filter-tabs';
import { MediaFrame } from '@/components/goldgetters/design/media-frame';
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
import {
  GoldgettersToolbar,
  GoldgettersToolbarGroup,
} from '@/components/goldgetters/layout/toolbar';
import { formatDate } from '@/lib/date-formatting';
import type { PublishedAlbumPage } from './data';

type AlbumsIndexProps = {
  result: PublishedAlbumPage;
};

const ALL_SEASONS = 'all';

function formatPhotoCount(count: number): string {
  return count === 1 ? '1 foto' : `${count} foto's`;
}

function formatAlbumCount(count: number): string {
  return count === 1 ? '1 album' : `${count} albums`;
}

export function AlbumsIndex({ result }: AlbumsIndexProps) {
  const [selectedSeason, setSelectedSeason] = useState<string>(ALL_SEASONS);
  const filterIdPrefix = useId();
  const filterPanelId = `${filterIdPrefix}-panel`;

  const seasons = useMemo(
    () =>
      Array.from(
        new Set(
          result.albums.flatMap((album) =>
            album.seasonLabel ? [album.seasonLabel] : [],
          ),
        ),
      ).sort((left, right) => right.localeCompare(left)),
    [result.albums],
  );

  const latestSeason = seasons[0] ?? null;

  const filteredAlbums = useMemo(() => {
    if (selectedSeason === ALL_SEASONS) {
      return result.albums;
    }
    return result.albums.filter(
      (album) => album.seasonLabel === selectedSeason,
    );
  }, [result.albums, selectedSeason]);

  const featuredAlbum = filteredAlbums[0] ?? null;
  const gridAlbums =
    filteredAlbums.length > 1 ? filteredAlbums.slice(1) : filteredAlbums;

  return (
    <GoldgettersStage>
      <GoldgettersContainer spacing="sm" width="editorial">
        <GoldgettersStack gap="xl">
          <GoldgettersStack gap="md">
            <GoldgettersToolbarGroup>
              <GoldgettersBadge tone="gold">
                Clubarchief · {formatAlbumCount(result.totalAlbums)}
              </GoldgettersBadge>
              <MonoText>{formatPhotoCount(result.totalPhotos)}</MonoText>
            </GoldgettersToolbarGroup>
            <DisplayTitle asChild size="intro">
              <h1>Foto&apos;s &amp; Albums.</h1>
            </DisplayTitle>
            <BodyText>
              Wedstrijdbeelden, toernooien en clubmomenten door de seizoenen
              heen.
            </BodyText>
          </GoldgettersStack>

          {featuredAlbum ? (
            <GoldgettersCard variant="flushWarm" interactive>
              <GoldgettersGrid columns="featuredSplit" gap="none">
                <Link
                  href={`/fotos/${featuredAlbum.slug}`}
                  aria-label={`Bekijk album ${featuredAlbum.title}`}
                >
                  <MediaFrame
                    variant="featured"
                    image={featuredAlbum.coverImage}
                    fallbackLabel="ZVC"
                    preload
                  />
                </Link>
                <GoldgettersCardBody>
                  <GoldgettersToolbarGroup>
                    <GoldgettersBadge tone="gold">
                      Uitgelicht album
                    </GoldgettersBadge>
                    {featuredAlbum.eventDate ? (
                      <MonoText>
                        <time dateTime={featuredAlbum.eventDate}>
                          {formatDate(featuredAlbum.eventDate, {
                            dateStyle: 'long',
                          })}
                        </time>
                      </MonoText>
                    ) : null}
                  </GoldgettersToolbarGroup>
                  <DisplayTitle size="callout">
                    <Link href={`/fotos/${featuredAlbum.slug}`}>
                      {featuredAlbum.title}
                    </Link>
                  </DisplayTitle>
                  <GoldgettersCardFooter>
                    <GoldgettersToolbarGroup>
                      <Images size={16} aria-hidden="true" />
                      <MonoText>
                        {formatPhotoCount(featuredAlbum.photoCount)}
                      </MonoText>
                    </GoldgettersToolbarGroup>
                    <GoldgettersButton asChild tone="primary">
                      <Link href={`/fotos/${featuredAlbum.slug}`}>
                        Bekijk album
                        <ArrowRight size={16} aria-hidden="true" />
                      </Link>
                    </GoldgettersButton>
                  </GoldgettersCardFooter>
                </GoldgettersCardBody>
              </GoldgettersGrid>
            </GoldgettersCard>
          ) : (
            <GoldgettersCard variant="subtle">
              <GoldgettersCardContent>
                <BodyText role="status" size="base" tone="muted">
                  Er zijn nog geen fotoalbums gepubliceerd.
                </BodyText>
              </GoldgettersCardContent>
            </GoldgettersCard>
          )}

          {result.albums.length > 0 ? (
            <GoldgettersStack gap="lg">
              {seasons.length > 1 ? (
                <GoldgettersToolbar>
                  <FilterTabs
                    ariaLabel="Filter albums op seizoen"
                    idPrefix={filterIdPrefix}
                    options={[
                      {
                        value: ALL_SEASONS,
                        label: `Alle seizoenen (${result.albums.length})`,
                      },
                      ...seasons.map((season) => {
                        const count = result.albums.filter(
                          (album) => album.seasonLabel === season,
                        ).length;
                        return {
                          value: season,
                          label: `${season} (${count})`,
                        };
                      }),
                    ]}
                    panelId={filterPanelId}
                    value={selectedSeason}
                    onValueChange={setSelectedSeason}
                  />
                  <MonoText aria-live="polite">
                    {formatAlbumCount(filteredAlbums.length)} getoond
                  </MonoText>
                </GoldgettersToolbar>
              ) : null}

              {(() => {
                const albumGrid = (
                  <GoldgettersGrid columns="three" gap="lg">
                    {gridAlbums.map((album) => {
                      const dateLabel = formatDate(album.eventDate, {
                        dateStyle: 'long',
                      });
                      const isLatestSeason =
                        album.seasonLabel !== null &&
                        album.seasonLabel === latestSeason;

                      return (
                        <article key={album.id}>
                          <GoldgettersCard variant="outlined">
                            <Link
                              href={`/fotos/${album.slug}`}
                              aria-label={`Open album ${album.title}`}
                            >
                              <MediaFrame
                                variant="video"
                                image={album.coverImage}
                                fallbackLabel="ZVC"
                              />
                            </Link>
                            <GoldgettersCardBody>
                              <GoldgettersToolbarGroup>
                                {album.seasonLabel ? (
                                  <GoldgettersBadge
                                    tone={isLatestSeason ? 'gold' : 'subtle'}
                                  >
                                    {album.seasonLabel}
                                  </GoldgettersBadge>
                                ) : null}
                                {dateLabel && album.eventDate ? (
                                  <MonoText>
                                    <time dateTime={album.eventDate}>
                                      {dateLabel}
                                    </time>
                                  </MonoText>
                                ) : null}
                              </GoldgettersToolbarGroup>
                              <DisplayTitle asChild size="panel">
                                <h3>
                                  <Link href={`/fotos/${album.slug}`}>
                                    {album.title}
                                  </Link>
                                </h3>
                              </DisplayTitle>
                              <GoldgettersCardFooter>
                                <MonoText>
                                  {formatPhotoCount(album.photoCount)}
                                </MonoText>
                                <InlineActionLink asChild>
                                  <Link href={`/fotos/${album.slug}`}>
                                    Open album
                                    <ArrowRight size={14} aria-hidden="true" />
                                  </Link>
                                </InlineActionLink>
                              </GoldgettersCardFooter>
                            </GoldgettersCardBody>
                          </GoldgettersCard>
                        </article>
                      );
                    })}
                  </GoldgettersGrid>
                );

                return seasons.length > 1 ? (
                  <FilterTabPanel
                    id={filterPanelId}
                    labelledBy={getFilterTabId(filterIdPrefix, selectedSeason)}
                  >
                    {albumGrid}
                  </FilterTabPanel>
                ) : (
                  albumGrid
                );
              })()}

              {result.totalPages > 1 ? (
                <nav aria-label="Paginatie fotoalbums">
                  <GoldgettersToolbar>
                    <div>
                      {result.hasPrevPage ? (
                        <GoldgettersButton asChild tone="secondary">
                          <Link
                            href={
                              result.page - 1 <= 1
                                ? '/fotos'
                                : `/fotos/pagina/${result.page - 1}`
                            }
                          >
                            <ArrowLeft size={16} aria-hidden="true" />
                            Vorige
                          </Link>
                        </GoldgettersButton>
                      ) : null}
                    </div>
                    <MonoText>
                      Pagina {result.page} van {result.totalPages}
                    </MonoText>
                    <div>
                      {result.hasNextPage ? (
                        <GoldgettersButton asChild tone="secondary">
                          <Link href={`/fotos/pagina/${result.page + 1}`}>
                            Volgende
                            <ArrowRight size={16} aria-hidden="true" />
                          </Link>
                        </GoldgettersButton>
                      ) : null}
                    </div>
                  </GoldgettersToolbar>
                </nav>
              ) : null}
            </GoldgettersStack>
          ) : null}
        </GoldgettersStack>
      </GoldgettersContainer>
    </GoldgettersStage>
  );
}
