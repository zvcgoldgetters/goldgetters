'use client';

import { formatPhotoCount } from '@/lib/text-formatting';

import { Empty, EmptyDescription } from '@/components/ui/empty';
import { PagePagination } from '@/components/goldgetters/layout/page-pagination';
import { useId, useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, Images } from 'lucide-react';
import { GoldgettersBadge } from '@/components/goldgetters/design/badge';
import { GoldgettersButton } from '@/components/goldgetters/design/button';
import {
  GoldgettersCard,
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
import { GoldgettersBreadcrumb } from '@/components/goldgetters/design/breadcrumb';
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

function formatAlbumCount(count: number): string {
  return count === 1 ? '1 album' : `${count} albums`;
}

export function AlbumsIndex({ result }: AlbumsIndexProps) {
  const previousPageHref =
    result.page <= 2 ? '/fotos' : `/fotos/pagina/${result.page - 1}`;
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
          {result.page > 1 ? (
            <GoldgettersBreadcrumb
              parentHref="/fotos"
              parentLabel="Foto's & Albums."
              currentLabel={`Pagina ${result.page}`}
            />
          ) : null}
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
            <GoldgettersCard variant="warm" interactive>
              <GoldgettersGrid columns="featuredSplit" gap="none">
                <Link
                  href={`/fotos/${featuredAlbum.slug}`}
                  aria-label={`Bekijk album ${featuredAlbum.title}`}
                >
                  <MediaFrame
                    variant="featured"
                    image={featuredAlbum.coverImage}
                    fallbackLabel="ZVC"
                    sizes="(max-width: 768px) 100vw, 55vw"
                    preload
                  />
                </Link>
                <GoldgettersCardContent>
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
                </GoldgettersCardContent>
              </GoldgettersGrid>
            </GoldgettersCard>
          ) : (
            <Empty>
              <EmptyDescription role="status">
                Er zijn nog geen fotoalbums gepubliceerd.
              </EmptyDescription>
            </Empty>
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
                          <GoldgettersCard>
                            <Link
                              href={`/fotos/${album.slug}`}
                              aria-label={`Open album ${album.title}`}
                            >
                              <MediaFrame
                                variant="video"
                                image={album.coverImage}
                                fallbackLabel="ZVC"
                                sizes="(max-width: 768px) 100vw, (max-width: 1024px) 50vw, 33vw"
                              />
                            </Link>
                            <GoldgettersCardContent>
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
                            </GoldgettersCardContent>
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

              <PagePagination
                label="Paginatie fotoalbums"
                previousLabel="Vorige"
                nextLabel="Volgende"
                showIcons
                page={result.page}
                totalPages={result.totalPages}
                previousHref={result.hasPrevPage ? previousPageHref : undefined}
                nextHref={
                  result.hasNextPage
                    ? `/fotos/pagina/${result.page + 1}`
                    : undefined
                }
              />
            </GoldgettersStack>
          ) : null}
        </GoldgettersStack>
      </GoldgettersContainer>
    </GoldgettersStage>
  );
}
