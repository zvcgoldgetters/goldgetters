'use client';

import { useMemo, useState, useSyncExternalStore } from 'react';
import { MapPin } from 'lucide-react';
import { GoldgettersBadge } from '@/components/goldgetters/design/badge';
import {
  GoldgettersCard,
  GoldgettersCardContent,
} from '@/components/goldgetters/design/card';
import { MediaFrame } from '@/components/goldgetters/design/media-frame';
import {
  BodyText,
  DisplayTitle,
  InlineActionLink,
  SectionLabel,
} from '@/components/goldgetters/design/typography';
import { GoldgettersContainer } from '@/components/goldgetters/layout/container';
import { GoldgettersGrid } from '@/components/goldgetters/layout/grid';
import { GoldgettersStack } from '@/components/goldgetters/layout/stack';
import { GoldgettersStage } from '@/components/goldgetters/layout/stage';
import {
  GoldgettersToolbar,
  GoldgettersToolbarGroup,
} from '@/components/goldgetters/layout/toolbar';
import { Separator } from '@/components/ui/separator';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { SeasonSelectControl } from '@/features/statistics/season-select';
import type { PublicMatchSummary } from './data';
import {
  classifyMatchType,
  getTeamInitials,
  getVenueMapUrl,
  isGoldgettersTeam,
  isTrainingOrPlaceholder,
  MATCH_TYPE_OPTIONS,
  UNASSIGNED_SEASON_CALENDAR_FILTER,
} from './matches-list-utils';

import {
  ArchivedSeasonBanner,
  MatchGroup,
  MatchesIntro,
  NextMatchBanner,
} from './matches-list-ui';

type StatusTab = 'all' | 'upcoming' | 'played';

export { formatMatchTeams, getTeamInitials } from './matches-list-utils';
export { MatchesIntro, MatchesLoadingSkeleton } from './matches-list-ui';

function VenueAddressLine({
  address,
  mapHref,
}: {
  address: string | null;
  mapHref: string | null;
}) {
  if (address && mapHref) {
    return (
      <InlineActionLink
        href={mapHref}
        target="_blank"
        rel="noopener noreferrer"
      >
        <MapPin size={14} aria-hidden="true" />
        {address}
      </InlineActionLink>
    );
  }
  if (address) {
    return (
      <BodyText size="detail" tone="muted">
        {address}
      </BodyText>
    );
  }
  if (mapHref) {
    return (
      <InlineActionLink
        href={mapHref}
        target="_blank"
        rel="noopener noreferrer"
      >
        <MapPin size={14} aria-hidden="true" />
        Bekijk op kaart
      </InlineActionLink>
    );
  }
  return null;
}

function resolveSummaryScopeLabel(
  filteredMatches: PublicMatchSummary[],
  typeFilter: string,
): string | null {
  const leagueLabels = Array.from(
    new Set(
      filteredMatches.flatMap((match) =>
        match.leagueName ? [match.leagueName] : [],
      ),
    ),
  );
  if (leagueLabels.length === 1) {
    return leagueLabels[0] ?? null;
  }
  if (typeFilter === 'all') {
    return null;
  }
  return (
    MATCH_TYPE_OPTIONS.find((option) => option.value === typeFilter)?.label ??
    null
  );
}

function isUpcomingMatch(
  match: PublicMatchSummary,
  minTimestamp: number,
): boolean {
  if (match.status !== 'scheduled' && match.status !== 'postponed') {
    return false;
  }
  const timestamp = Date.parse(match.date);
  return Number.isFinite(timestamp) && timestamp >= minTimestamp;
}

export function MatchesContent({
  matches,
  siteOrigin,
}: {
  matches: PublicMatchSummary[];
  siteOrigin?: string;
}) {
  const seasons = useMemo(
    () =>
      Array.from(
        new Set(
          matches.flatMap((match) =>
            match.seasonName ? [match.seasonName] : [],
          ),
        ),
      ).sort((left, right) => right.localeCompare(left)),
    [matches],
  );

  const hasUnassignedSeason = useMemo(
    () => matches.some((match) => !match.seasonName),
    [matches],
  );

  const search = useSyncExternalStore(
    () => () => {},
    () => window.location.search,
    () => '',
  );

  const [manualSeason, setSelectedSeason] = useState<string | null>(null);

  const selectedSeason = useMemo(() => {
    if (manualSeason !== null) {
      return manualSeason;
    }
    const requestedSeason = new URLSearchParams(search).get('seizoen');
    if (requestedSeason === 'all') {
      return 'all';
    }
    if (requestedSeason === 'unknown' && hasUnassignedSeason) {
      return 'unknown';
    }
    if (requestedSeason && seasons.includes(requestedSeason)) {
      return requestedSeason;
    }
    return seasons[0] ?? 'all';
  }, [manualSeason, search, seasons, hasUnassignedSeason]);
  const selectedSeasonFeedId = useMemo(() => {
    if (selectedSeason === 'all') {
      return null;
    }
    if (selectedSeason === 'unknown') {
      return UNASSIGNED_SEASON_CALENDAR_FILTER;
    }
    return (
      matches.find((match) => match.seasonName === selectedSeason)?.seasonId ??
      null
    );
  }, [matches, selectedSeason]);
  const [statusTab, setStatusTab] = useState<StatusTab>('all');
  const [typeFilter, setTypeFilter] = useState<string>('all');

  const seasonMatches = useMemo(() => {
    if (selectedSeason === 'all' || seasons.length === 0) {
      return matches;
    }
    if (selectedSeason === 'unknown') {
      return matches.filter((match) => !match.seasonName);
    }
    return matches.filter((match) => match.seasonName === selectedSeason);
  }, [matches, seasons.length, selectedSeason]);

  const filteredMatches = useMemo(() => {
    if (typeFilter === 'all') {
      return seasonMatches;
    }
    return seasonMatches.filter(
      (match) => classifyMatchType(match) === typeFilter,
    );
  }, [seasonMatches, typeFilter]);

  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);
  const minTimestamp = startOfToday.getTime();

  const upcomingMatches = useMemo(
    () =>
      filteredMatches
        .filter((match) => isUpcomingMatch(match, minTimestamp))
        .toSorted((first, second) => first.date.localeCompare(second.date)),
    [filteredMatches, minTimestamp],
  );

  const playedMatches = useMemo(
    () =>
      filteredMatches
        .filter((match) => !isUpcomingMatch(match, minTimestamp))
        .toSorted((first, second) => second.date.localeCompare(first.date)),
    [filteredMatches, minTimestamp],
  );

  const heroUpcomingMatch = useMemo(
    () =>
      upcomingMatches.find((match) => !isTrainingOrPlaceholder(match)) ?? null,
    [upcomingMatches],
  );

  const venues = useMemo(() => {
    type VenueAccumulator = {
      name: string;
      address: string | null;
      mapUrl: string | null;
      image: { src: string; alt: string } | null;
      homeMatches: number;
    };
    const byName = seasonMatches.reduce<Record<string, VenueAccumulator>>(
      (acc, match) => {
        if (!match.venueName) {
          return acc;
        }
        const existing = acc[match.venueName];
        const homeIncrement = isGoldgettersTeam(match.homeTeamName) ? 1 : 0;
        const next: VenueAccumulator = existing
          ? {
              ...existing,
              address: existing.address ?? match.venueAddress ?? null,
              mapUrl: existing.mapUrl ?? match.venueMapUrl ?? null,
              image: existing.image ?? match.venueImage ?? null,
              homeMatches: existing.homeMatches + homeIncrement,
            }
          : {
              name: match.venueName,
              address: match.venueAddress ?? null,
              mapUrl: match.venueMapUrl ?? null,
              image: match.venueImage ?? null,
              homeMatches: homeIncrement,
            };
        return { ...acc, [match.venueName]: next };
      },
      {},
    );
    const entries = Object.values(byName);
    const maxHomeMatches = Math.max(
      0,
      ...entries.map((entry) => entry.homeMatches),
    );
    return entries
      .map(({ homeMatches, ...entry }) => ({
        ...entry,
        isHome: maxHomeMatches > 0 && homeMatches === maxHomeMatches,
      }))
      .sort((first, second) => {
        if (first.isHome !== second.isHome) {
          return first.isHome ? -1 : 1;
        }
        return first.name.localeCompare(second.name, 'nl');
      });
  }, [seasonMatches]);

  const hasStatusFilter =
    upcomingMatches.length > 0 && playedMatches.length > 0;
  const activeStatusTab: StatusTab = hasStatusFilter ? statusTab : 'all';

  const summaryScopeLabel = resolveSummaryScopeLabel(
    filteredMatches,
    typeFilter,
  );

  if (matches.length === 0) {
    return (
      <>
        <MatchesIntro siteOrigin={siteOrigin} />
        <Separator />
        <BodyText size="base" tone="muted">
          Er zijn momenteel geen wedstrijden beschikbaar.
        </BodyText>
      </>
    );
  }

  return (
    <GoldgettersStack gap="xl">
      <MatchesIntro siteOrigin={siteOrigin} seasonId={selectedSeasonFeedId} />
      <GoldgettersToolbar>
        <GoldgettersToolbarGroup>
          {seasons.length > 0 ? (
            <SeasonSelectControl
              seasons={seasons.map((name) => ({ id: name, name }))}
              selectedSeasonId={
                selectedSeason === 'all' ? null : selectedSeason
              }
              includeUnassigned={hasUnassignedSeason}
              onSeasonChange={(seasonId) => {
                const nextSeason = seasonId ?? 'all';
                setSelectedSeason(nextSeason);
                const url = new URL(window.location.href);
                if (nextSeason === seasons[0]) {
                  url.searchParams.delete('seizoen');
                } else {
                  url.searchParams.set('seizoen', nextSeason);
                }
                window.history.replaceState(null, '', url.toString());
                if (!hasStatusFilter) {
                  setStatusTab('all');
                }
              }}
            />
          ) : null}
          <Tabs
            value={typeFilter}
            onValueChange={(value) => {
              setTypeFilter(value);
              if (!hasStatusFilter) {
                setStatusTab('all');
              }
            }}
          >
            <TabsList aria-label="Filter op type wedstrijd">
              {MATCH_TYPE_OPTIONS.map((option) => (
                <TabsTrigger key={option.value} value={option.value}>
                  {option.label}
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>
        </GoldgettersToolbarGroup>

        {hasStatusFilter ? (
          <Tabs
            value={activeStatusTab}
            onValueChange={(value) => setStatusTab(value as StatusTab)}
          >
            <TabsList aria-label="Filter wedstrijden op status">
              <TabsTrigger value="all">
                Alle matchen ({filteredMatches.length})
              </TabsTrigger>
              <TabsTrigger value="upcoming">
                Komende ({upcomingMatches.length})
              </TabsTrigger>
              <TabsTrigger value="played">
                Gespeeld ({playedMatches.length})
              </TabsTrigger>
            </TabsList>
          </Tabs>
        ) : null}
      </GoldgettersToolbar>

      {heroUpcomingMatch ? (
        <NextMatchBanner
          match={heroUpcomingMatch}
          seasonFilter={selectedSeason}
        />
      ) : null}
      {!heroUpcomingMatch &&
      selectedSeason !== 'all' &&
      selectedSeason !== 'unknown' ? (
        <ArchivedSeasonBanner
          seasonId={
            filteredMatches.find((match) => match.seasonId)?.seasonId ?? null
          }
          seasonName={selectedSeason}
          scopeLabel={summaryScopeLabel}
          playedMatches={playedMatches}
        />
      ) : null}

      {activeStatusTab === 'upcoming' ||
      (activeStatusTab === 'all' && upcomingMatches.length > 0) ? (
        <MatchGroup
          headingId="upcoming-matches"
          title="Komende wedstrijden"
          countTone="gold"
          emptyMessage="Geen komende wedstrijden gepland."
          matches={upcomingMatches}
          showMatchOutcome={false}
          seasonFilter={selectedSeason}
        />
      ) : null}

      {activeStatusTab !== 'upcoming' ? (
        <MatchGroup
          headingId="past-matches"
          title="Gespeelde wedstrijden"
          countTone="subtle"
          emptyMessage="Nog geen gespeelde wedstrijden beschikbaar."
          matches={playedMatches}
          showMatchOutcome
          seasonFilter={selectedSeason}
        />
      ) : null}

      {venues.length > 0 ? (
        <section aria-labelledby="venues-heading">
          <GoldgettersStack gap="lg">
            <GoldgettersStack gap="sm">
              <SectionLabel>Locaties</SectionLabel>
              <DisplayTitle asChild size="callout">
                <h2 id="venues-heading">Zalen &amp; Sporthallen</h2>
              </DisplayTitle>
            </GoldgettersStack>
            <GoldgettersGrid columns="twoSm" gap="lg">
              {venues.map((venue) => (
                <GoldgettersCard key={venue.name} variant="flushWarm">
                  <MediaFrame
                    variant="venue"
                    image={venue.image}
                    fallbackLabel={getTeamInitials(venue.name)}
                  />
                  <GoldgettersCardContent spacing="compact">
                    <GoldgettersStack gap="sm">
                      <GoldgettersToolbar>
                        <DisplayTitle asChild size="panel">
                          <h3>{venue.name}</h3>
                        </DisplayTitle>
                        <GoldgettersBadge
                          tone={venue.isHome ? 'gold' : 'subtle'}
                        >
                          {venue.isHome ? 'Thuisbasis' : 'Uitzaal'}
                        </GoldgettersBadge>
                      </GoldgettersToolbar>
                      <VenueAddressLine
                        address={venue.address}
                        mapHref={getVenueMapUrl(venue)}
                      />
                    </GoldgettersStack>
                  </GoldgettersCardContent>
                </GoldgettersCard>
              ))}
            </GoldgettersGrid>
          </GoldgettersStack>
        </section>
      ) : null}
    </GoldgettersStack>
  );
}

export function MatchesList({ matches }: { matches: PublicMatchSummary[] }) {
  return (
    <GoldgettersStage>
      <GoldgettersContainer spacing="sm" width="editorial">
        <GoldgettersStack gap="xl">
          <MatchesContent matches={matches} />
        </GoldgettersStack>
      </GoldgettersContainer>
    </GoldgettersStage>
  );
}
