'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, Handshake, MapPin, Trophy } from 'lucide-react';
import {
  GoldgettersBadge,
  MatchResultBadge,
} from '@/components/goldgetters/design/badge';
import {
  GoldgettersCard,
  GoldgettersCardContent,
} from '@/components/goldgetters/design/card';
import {
  DesktopTableFrame,
  HiddenTableCaption,
  MobileCardList,
  RightAlignedCell,
  RightAlignedHead,
  TablePrimaryLink,
  WideDataTable,
} from '@/components/goldgetters/design/data-table';
import {
  MatchFixtureCell,
  MatchHeroStrip,
  MatchHeroVersus,
  MatchScoreCell,
  MatchTeamSide,
  MatchTypeSelect,
  SeasonPillSelect,
} from '@/components/goldgetters/design/match-strip';
import { MediaFrame } from '@/components/goldgetters/design/media-frame';
import {
  BodyText,
  DisplayTitle,
  GoldgettersTeamText,
  InlineActionLink,
  MonoText,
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
import {
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import type { MatchStatus, PublicMatchSummary } from './data';

type MatchTypeCategory = 'Competitie' | 'Beker' | 'Vriendschappelijk';
type StatusTab = 'all' | 'upcoming' | 'played';

const STATUS_LABELS: Record<MatchStatus, string> = {
  scheduled: 'Gepland',
  played: 'Gespeeld',
  postponed: 'Uitgesteld',
  cancelled: 'Geannuleerd',
};

const MATCH_TYPE_OPTIONS: readonly { value: string; label: string }[] = [
  { value: 'all', label: 'Alle types' },
  { value: 'Competitie', label: 'Competitie' },
  { value: 'Beker', label: 'Beker' },
  { value: 'Vriendschappelijk', label: 'Vriendschappelijk' },
];

export function formatMatchDate(isoDate: string): string {
  const parsed = new Date(isoDate);
  if (Number.isNaN(parsed.getTime())) {
    return isoDate;
  }
  return new Intl.DateTimeFormat('nl-BE', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Europe/Brussels',
  }).format(parsed);
}

export function formatMatchTeams(match: PublicMatchSummary): string {
  if (match.homeTeamName && match.awayTeamName) {
    return `${match.homeTeamName} - ${match.awayTeamName}`;
  }
  return match.title;
}

function isGoldgettersTeam(name: string | null): boolean {
  return name !== null && name.toLowerCase().includes('goldgetters');
}

function getTeamInitials(name: string | null): string {
  if (!name) {
    return '?';
  }
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length >= 2) {
    return `${words[0]?.[0] ?? ''}${words[1]?.[0] ?? ''}`.toUpperCase();
  }
  return name.slice(0, 2).toUpperCase();
}

function classifyMatchType(match: PublicMatchSummary): MatchTypeCategory {
  const text = `${match.leagueName ?? ''} ${match.title}`.toLowerCase();
  if (text.includes('beker') || text.includes('cup')) {
    return 'Beker';
  }
  if (
    text.includes('vriendschappelijk') ||
    text.includes('friendly') ||
    text.includes('oefen') ||
    text.includes('gala')
  ) {
    return 'Vriendschappelijk';
  }
  return 'Competitie';
}

function isTrainingOrPlaceholder(match: PublicMatchSummary): boolean {
  const text = match.title.toLowerCase();
  return (
    text.includes('training') ||
    !match.homeTeamName ||
    !match.awayTeamName ||
    match.homeTeamName.trim() === '?' ||
    match.awayTeamName.trim() === '?'
  );
}

function computeOutcome(match: PublicMatchSummary): 'W' | 'G' | 'V' | null {
  if (match.homeScore === null || match.awayScore === null) {
    return null;
  }
  if (match.homeScore === match.awayScore) {
    return 'G';
  }
  const goldHome = isGoldgettersTeam(match.homeTeamName);
  const goldAway = isGoldgettersTeam(match.awayTeamName);
  if (!goldHome && !goldAway) {
    return null;
  }
  const goldScored = goldHome ? match.homeScore : match.awayScore;
  const oppScored = goldHome ? match.awayScore : match.homeScore;
  return goldScored > oppScored ? 'W' : 'V';
}

function getMatchTypeTone(
  type: MatchTypeCategory,
): 'gold' | 'subtle' | 'neutral' {
  if (type === 'Beker') {
    return 'gold';
  }
  if (type === 'Vriendschappelijk') {
    return 'subtle';
  }
  return 'neutral';
}

function MatchTypeIcon({ type }: { type: MatchTypeCategory }) {
  if (type === 'Beker') {
    return <Trophy size={12} aria-hidden="true" />;
  }
  if (type === 'Vriendschappelijk') {
    return <Handshake size={12} aria-hidden="true" />;
  }
  return null;
}

function MatchTypeBadge({ type }: { type: MatchTypeCategory }) {
  return (
    <GoldgettersBadge tone={getMatchTypeTone(type)}>
      <MatchTypeIcon type={type} />
      {type}
    </GoldgettersBadge>
  );
}

function TeamCrest({ name }: { name: string | null }) {
  return (
    <MediaFrame
      variant="crestSmall"
      alt={name ?? 'Onbekend team'}
      fallbackLabel={getTeamInitials(name)}
    />
  );
}

function NextMatchBanner({ match }: { match: PublicMatchSummary }) {
  const isHome = isGoldgettersTeam(match.homeTeamName);
  const homeName = match.homeTeamName ?? 'Thuisploeg';
  const awayName = match.awayTeamName ?? 'Uitploeg';

  return (
    <section aria-label="Volgende wedstrijd">
      <MatchHeroStrip>
        <GoldgettersStack gap="sm">
          <SectionLabel>Volgende wedstrijd</SectionLabel>
          <MonoText>
            <time dateTime={match.date}>{formatMatchDate(match.date)}</time>
          </MonoText>
          {match.venueName ? (
            <BodyText size="detail" tone="muted">
              {match.venueName}
            </BodyText>
          ) : null}
        </GoldgettersStack>

        <MatchHeroVersus>
          <MatchTeamSide align="right">
            <GoldgettersTeamText isGoldgetters={isGoldgettersTeam(homeName)}>
              {homeName}
            </GoldgettersTeamText>
            <TeamCrest name={homeName} />
          </MatchTeamSide>
          <MonoText>vs</MonoText>
          <MatchTeamSide align="left">
            <TeamCrest name={awayName} />
            <GoldgettersTeamText isGoldgetters={isGoldgettersTeam(awayName)}>
              {awayName}
            </GoldgettersTeamText>
          </MatchTeamSide>
        </MatchHeroVersus>

        <GoldgettersToolbarGroup>
          <GoldgettersBadge tone="gold">
            {isHome ? 'Thuiswedstrijd' : 'Uitwedstrijd'}
          </GoldgettersBadge>
          <InlineActionLink asChild>
            <Link href={`/wedstrijden/${match.id}`}>
              Details
              <ArrowRight size={14} aria-hidden="true" />
            </Link>
          </InlineActionLink>
        </GoldgettersToolbarGroup>
      </MatchHeroStrip>
    </section>
  );
}

function ArchivedSeasonBanner({
  seasonName,
  playedMatches,
}: {
  seasonName: string;
  playedMatches: PublicMatchSummary[];
}) {
  const summary = playedMatches.reduce(
    (acc, match) => {
      const outcome = computeOutcome(match);
      if (outcome === 'W') {
        return { ...acc, wins: acc.wins + 1 };
      }
      if (outcome === 'G') {
        return { ...acc, draws: acc.draws + 1 };
      }
      if (outcome === 'V') {
        return { ...acc, losses: acc.losses + 1 };
      }
      return acc;
    },
    { wins: 0, draws: 0, losses: 0 },
  );

  return (
    <section aria-label="Afgesloten seizoen">
      <MatchHeroStrip>
        <GoldgettersStack gap="sm">
          <SectionLabel>Afgesloten seizoen</SectionLabel>
          <DisplayTitle size="panel">Seizoen {seasonName}</DisplayTitle>
        </GoldgettersStack>
        <GoldgettersToolbarGroup>
          <MonoText>{playedMatches.length} gespeeld</MonoText>
          <GoldgettersBadge tone="gold">{summary.wins} W</GoldgettersBadge>
          <GoldgettersBadge tone="subtle">{summary.draws} G</GoldgettersBadge>
          <GoldgettersBadge tone="neutral">{summary.losses} V</GoldgettersBadge>
        </GoldgettersToolbarGroup>
      </MatchHeroStrip>
    </section>
  );
}

function MatchRowCard({ match }: { match: PublicMatchSummary }) {
  const hasScore = match.homeScore !== null && match.awayScore !== null;
  const outcome = computeOutcome(match);
  const matchType = classifyMatchType(match);

  return (
    <GoldgettersCard variant="outlined">
      <GoldgettersCardContent spacing="compact">
        <GoldgettersStack gap="sm">
          <GoldgettersToolbarGroup>
            <MatchTypeBadge type={matchType} />
            <MonoText>
              <time dateTime={match.date}>{formatMatchDate(match.date)}</time>
            </MonoText>
          </GoldgettersToolbarGroup>
          <DisplayTitle asChild size="detail">
            <h3>
              <Link href={`/wedstrijden/${match.id}`}>
                {formatMatchTeams(match)}
              </Link>
            </h3>
          </DisplayTitle>
          <GoldgettersToolbar>
            <BodyText size="detail" tone="muted">
              {match.venueName ?? 'Locatie nog te bepalen'}
            </BodyText>
            {hasScore ? (
              <MatchScoreCell>
                <MonoText>
                  {match.homeScore} - {match.awayScore}
                </MonoText>
                {outcome ? <MatchResultBadge outcome={outcome} /> : null}
              </MatchScoreCell>
            ) : (
              <GoldgettersBadge tone="subtle">
                {STATUS_LABELS[match.status]}
              </GoldgettersBadge>
            )}
          </GoldgettersToolbar>
        </GoldgettersStack>
      </GoldgettersCardContent>
    </GoldgettersCard>
  );
}

function MatchGroup({
  headingId,
  title,
  countTone,
  emptyMessage,
  matches,
}: {
  headingId: string;
  title: string;
  countTone: 'gold' | 'subtle';
  emptyMessage: string;
  matches: PublicMatchSummary[];
}) {
  return (
    <section aria-labelledby={headingId}>
      <GoldgettersStack gap="md">
        <GoldgettersToolbarGroup>
          <DisplayTitle asChild size="callout">
            <h2 id={headingId}>{title}</h2>
          </DisplayTitle>
          <GoldgettersBadge tone={countTone}>{matches.length}</GoldgettersBadge>
        </GoldgettersToolbarGroup>

        {matches.length === 0 ? (
          <BodyText size="base" tone="muted">
            {emptyMessage}
          </BodyText>
        ) : (
          <>
            <MobileCardList>
              {matches.map((match) => (
                <MatchRowCard key={String(match.id)} match={match} />
              ))}
            </MobileCardList>
            <DesktopTableFrame>
              <WideDataTable>
                <HiddenTableCaption>{title}</HiddenTableCaption>
                <TableHeader>
                  <TableRow>
                    <TableHead>Type</TableHead>
                    <TableHead>Datum &amp; uur</TableHead>
                    <TableHead>Affiche</TableHead>
                    <TableHead>Locatie</TableHead>
                    <RightAlignedHead>Uitslag / status</RightAlignedHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {matches.map((match) => {
                    const hasScore =
                      match.homeScore !== null && match.awayScore !== null;
                    const outcome = computeOutcome(match);
                    const homeName = match.homeTeamName ?? match.title;
                    const awayName = match.awayTeamName;

                    return (
                      <TableRow key={String(match.id)}>
                        <TableCell>
                          <MatchTypeBadge type={classifyMatchType(match)} />
                        </TableCell>
                        <TableCell>
                          <MonoText>
                            <time dateTime={match.date}>
                              {formatMatchDate(match.date)}
                            </time>
                          </MonoText>
                        </TableCell>
                        <TableCell>
                          {awayName ? (
                            <TablePrimaryLink href={`/wedstrijden/${match.id}`}>
                              <MatchFixtureCell>
                                <MatchTeamSide align="right">
                                  <GoldgettersTeamText
                                    isGoldgetters={isGoldgettersTeam(homeName)}
                                  >
                                    {homeName}
                                  </GoldgettersTeamText>
                                  <TeamCrest name={homeName} />
                                </MatchTeamSide>
                                <MonoText>-</MonoText>
                                <MatchTeamSide align="left">
                                  <TeamCrest name={awayName} />
                                  <GoldgettersTeamText
                                    isGoldgetters={isGoldgettersTeam(awayName)}
                                  >
                                    {awayName}
                                  </GoldgettersTeamText>
                                </MatchTeamSide>
                              </MatchFixtureCell>
                            </TablePrimaryLink>
                          ) : (
                            <TablePrimaryLink href={`/wedstrijden/${match.id}`}>
                              {formatMatchTeams(match)}
                            </TablePrimaryLink>
                          )}
                        </TableCell>
                        <TableCell>
                          {match.venueName ?? 'Nog te bepalen'}
                        </TableCell>
                        <RightAlignedCell>
                          {hasScore ? (
                            <MatchScoreCell>
                              <MonoText>
                                {match.homeScore} - {match.awayScore}
                              </MonoText>
                              {outcome ? (
                                <MatchResultBadge outcome={outcome} />
                              ) : null}
                            </MatchScoreCell>
                          ) : (
                            <GoldgettersBadge tone="subtle">
                              {STATUS_LABELS[match.status]}
                            </GoldgettersBadge>
                          )}
                        </RightAlignedCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </WideDataTable>
            </DesktopTableFrame>
          </>
        )}
      </GoldgettersStack>
    </section>
  );
}

export function MatchesIntro() {
  return (
    <GoldgettersStack gap="md">
      <SectionLabel>Kalender &amp; Uitslagen</SectionLabel>
      <DisplayTitle asChild size="intro">
        <h1>Wedstrijden &amp; Kalender.</h1>
      </DisplayTitle>
      <BodyText>
        Bekijk de komende wedstrijden, uitslagen en sporthallen van ZVC
        Goldgetters.
      </BodyText>
    </GoldgettersStack>
  );
}

export function MatchesContent({ matches }: { matches: PublicMatchSummary[] }) {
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

  const seasonOptions = useMemo(
    () => [
      ...seasons.map((season) => ({
        value: season,
        label: `Seizoen ${season}`,
      })),
      ...(seasons.length > 1 || hasUnassignedSeason
        ? [{ value: 'all', label: 'Alle seizoenen' }]
        : []),
      ...(hasUnassignedSeason
        ? [{ value: 'unknown', label: 'Zonder seizoen' }]
        : []),
    ],
    [hasUnassignedSeason, seasons],
  );

  const [selectedSeason, setSelectedSeason] = useState<string>(
    seasons[0] ?? 'all',
  );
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

  const upcomingMatches = useMemo(
    () =>
      filteredMatches
        .filter(
          (match) =>
            match.status === 'scheduled' || match.status === 'postponed',
        )
        .toSorted((first, second) => first.date.localeCompare(second.date)),
    [filteredMatches],
  );

  const playedMatches = useMemo(
    () =>
      filteredMatches
        .filter(
          (match) => match.status === 'played' || match.status === 'cancelled',
        )
        .toSorted((first, second) => second.date.localeCompare(first.date)),
    [filteredMatches],
  );

  const heroUpcomingMatch = useMemo(() => {
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);
    const minTimestamp = startOfToday.getTime();
    return (
      upcomingMatches.find((match) => {
        if (isTrainingOrPlaceholder(match)) {
          return false;
        }
        const timestamp = Date.parse(match.date);
        return Number.isFinite(timestamp) && timestamp >= minTimestamp;
      }) ?? null
    );
  }, [upcomingMatches]);

  const venues = useMemo(() => {
    const entries = seasonMatches.flatMap((match) =>
      match.venueName
        ? [
            {
              name: match.venueName,
              address: match.venueAddress ?? null,
              mapUrl: match.venueMapUrl ?? null,
              isHome: isGoldgettersTeam(match.homeTeamName),
            },
          ]
        : [],
    );
    return entries.reduce<
      {
        name: string;
        address: string | null;
        mapUrl: string | null;
        isHome: boolean;
      }[]
    >((acc, entry) => {
      const exists = acc.some((item) => item.name === entry.name);
      return exists ? acc : [...acc, entry];
    }, []);
  }, [seasonMatches]);

  const leagueLabel =
    seasonMatches.find((match) => match.leagueName !== null)?.leagueName ??
    null;

  if (matches.length === 0) {
    return (
      <>
        <Separator />
        <BodyText size="base" tone="muted">
          Er zijn momenteel geen wedstrijden beschikbaar.
        </BodyText>
      </>
    );
  }

  return (
    <GoldgettersStack gap="xl">
      {seasons.length > 0 ? (
        <GoldgettersToolbarGroup>
          <SeasonPillSelect
            label="Kies seizoen"
            value={selectedSeason}
            options={seasonOptions}
            onChange={setSelectedSeason}
          />
          {leagueLabel ? <MonoText>{leagueLabel}</MonoText> : null}
        </GoldgettersToolbarGroup>
      ) : null}

      {heroUpcomingMatch ? <NextMatchBanner match={heroUpcomingMatch} /> : null}
      {!heroUpcomingMatch &&
      selectedSeason !== 'all' &&
      selectedSeason !== 'unknown' ? (
        <ArchivedSeasonBanner
          seasonName={selectedSeason}
          playedMatches={playedMatches}
        />
      ) : null}

      <GoldgettersToolbar>
        <Tabs
          value={statusTab}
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

        <MatchTypeSelect
          label="Filter op type wedstrijd"
          value={typeFilter}
          options={MATCH_TYPE_OPTIONS}
          onChange={setTypeFilter}
        />
      </GoldgettersToolbar>

      {statusTab !== 'played' ? (
        <MatchGroup
          headingId="upcoming-matches"
          title="Komende wedstrijden"
          countTone="gold"
          emptyMessage="Geen komende wedstrijden gepland."
          matches={upcomingMatches}
        />
      ) : null}

      {statusTab !== 'upcoming' ? (
        <MatchGroup
          headingId="past-matches"
          title="Gespeelde wedstrijden"
          countTone="subtle"
          emptyMessage="Nog geen gespeelde wedstrijden beschikbaar."
          matches={playedMatches}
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
              {venues.slice(0, 4).map((venue) => (
                <GoldgettersCard key={venue.name} variant="flushWarm">
                  <MediaFrame
                    variant="venue"
                    alt={venue.name}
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
                      {venue.address ? (
                        <BodyText size="detail" tone="muted">
                          {venue.address}
                        </BodyText>
                      ) : null}
                      {venue.mapUrl ? (
                        <InlineActionLink
                          href={venue.mapUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          <MapPin size={14} aria-hidden="true" />
                          Bekijk op kaart
                        </InlineActionLink>
                      ) : null}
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
          <MatchesIntro />
          <MatchesContent matches={matches} />
        </GoldgettersStack>
      </GoldgettersContainer>
    </GoldgettersStage>
  );
}
