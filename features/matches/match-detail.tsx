import { formatDate } from '@/lib/date-formatting';
import { MapPin } from 'lucide-react';
import {
  GoldgettersBadge,
  MatchResultBadge,
} from '@/components/goldgetters/design/badge';
import {
  GoldgettersCard,
  GoldgettersCardContent,
  GoldgettersCardHeader,
} from '@/components/goldgetters/design/card';
import {
  MatchCardDot,
  MatchCenteredTimeline,
  MatchCenteredTimelineDivider,
  MatchCenteredTimelineRow,
  MatchLeagueLogo,
  MatchMetaBar,
  MatchMetaDate,
  MatchMetaSeparator,
  MatchMetaVenueLink,
  MatchOutcomeBar,
  MatchOutcomeLegend,
  MatchPlayerChipLink,
  MatchScoreboard,
  MatchScoreboardCenter,
  MatchScoreboardScore,
  MatchScoreboardSide,
  MatchScoreboardValue,
  MatchTeamLink,
  MatchTeamLinkLabel,
  MatchTimeline,
  MatchTimelineItem,
  MatchTopScorersTable,
  MatchVenueAside,
} from '@/components/goldgetters/design/match-strip';
import { MediaFrame } from '@/components/goldgetters/design/media-frame';
import { ShirtNumberBadge } from '@/components/goldgetters/design/shirt-number-badge';
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from '@/components/ui/breadcrumb';
import {
  BodyText,
  DisplayTitle,
  InlineActionLink,
  MatchOpponentLink,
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
import {
  buildOpponentStatsHref,
  buildPublicTeamHref,
  isGoldgettersTeam,
} from '@/lib/statistics';
import type { PublicMatchDetail, PublicMatchEvent } from './data';
import { HeadToHeadTable } from './head-to-head-collapsible';
import { MatchesBackLink } from './matches-back-link';
import {
  formatMatchTeams,
  getNoScoreStatusLabel,
  getTeamInitials,
  getVenueMapUrl,
} from './matches-list-utils';

const EVENT_TYPE_LABELS: Record<PublicMatchEvent['eventType'], string> = {
  goal: 'Doelpunt',
  'yellow-card': 'Gele kaart',
  'red-card': 'Rode kaart',
};

type ScorerStat = {
  playerId: string | null;
  name: string;
  goals: number;
  assists: number;
  total: number;
};

type TimelineEntry = {
  event: PublicMatchEvent;
  side: 'left' | 'right';
  runningScore: string | null;
  label: string;
  sublabel: string | null;
  cardTone: 'yellow' | 'red' | null;
};

function describeMatchEvent(event: PublicMatchEvent): string {
  const baseLabel = EVENT_TYPE_LABELS[event.eventType];
  if (event.ownGoal === 'goldgetters') {
    return `${baseLabel} (eigen doelpunt Goldgetters)`;
  }
  if (event.ownGoal === 'opponent') {
    return `${baseLabel} (eigen doelpunt tegenstander)`;
  }
  return baseLabel;
}

function computeOutcome(match: PublicMatchDetail): 'W' | 'G' | 'V' | null {
  if (match.homeScore === null || match.awayScore === null) {
    return null;
  }
  if (match.homeScore === match.awayScore) {
    return 'G';
  }
  const goldHome = isGoldgettersTeam(
    match.homeTeamName,
    match.homeTeamSlug ?? null,
  );
  const goldAway = isGoldgettersTeam(
    match.awayTeamName,
    match.awayTeamSlug ?? null,
  );
  if (!goldHome && !goldAway) {
    return null;
  }
  const goldScored = goldHome ? match.homeScore : match.awayScore;
  const oppScored = goldHome ? match.awayScore : match.homeScore;
  return goldScored > oppScored ? 'W' : 'V';
}

function buildTopScorers(events: PublicMatchEvent[]): ScorerStat[] {
  const countsByName = events.reduce<
    Record<string, { playerId: string | null; goals: number; assists: number }>
  >((acc, event) => {
    if (event.eventType !== 'goal' || event.ownGoal === 'goldgetters') {
      return acc;
    }
    const withGoal = event.playerName
      ? {
          ...acc,
          [event.playerName]: {
            playerId: acc[event.playerName]?.playerId ?? event.playerId ?? null,
            goals: (acc[event.playerName]?.goals ?? 0) + 1,
            assists: acc[event.playerName]?.assists ?? 0,
          },
        }
      : acc;
    if (!event.assistPlayerName) {
      return withGoal;
    }
    return {
      ...withGoal,
      [event.assistPlayerName]: {
        playerId:
          withGoal[event.assistPlayerName]?.playerId ??
          event.assistPlayerId ??
          null,
        goals: withGoal[event.assistPlayerName]?.goals ?? 0,
        assists: (withGoal[event.assistPlayerName]?.assists ?? 0) + 1,
      },
    };
  }, {});

  return Object.entries(countsByName)
    .map(([name, counts]) => ({
      playerId: counts.playerId,
      name,
      goals: counts.goals,
      assists: counts.assists,
      total: counts.goals + counts.assists,
    }))
    .sort(
      (first, second) =>
        second.total - first.total ||
        second.goals - first.goals ||
        first.name.localeCompare(second.name),
    );
}

function isEventOnGoldgettersSide(event: PublicMatchEvent): boolean {
  if (event.ownGoal === 'goldgetters') {
    return false;
  }
  if (event.ownGoal === 'opponent') {
    return true;
  }
  return Boolean(event.playerName);
}

function getCardToneForEvent(
  eventType: PublicMatchEvent['eventType'],
): 'yellow' | 'red' | null {
  if (eventType === 'yellow-card') {
    return 'yellow';
  }
  if (eventType === 'red-card') {
    return 'red';
  }
  return null;
}

function buildTimelineEntries(
  events: PublicMatchEvent[],
  opponentName: string,
  isHomeGoldgetters: boolean,
): TimelineEntry[] {
  const sorted = [...events].sort((first, second) => {
    const firstMin = first.minute ?? Number.MAX_SAFE_INTEGER;
    const secondMin = second.minute ?? Number.MAX_SAFE_INTEGER;
    return firstMin - secondMin;
  });

  return sorted.reduce<{
    homeGoals: number;
    awayGoals: number;
    entries: TimelineEntry[];
  }>(
    (acc, event) => {
      const isGoldgettersSide = isEventOnGoldgettersSide(event);
      const isHomeSide = isHomeGoldgetters
        ? isGoldgettersSide
        : !isGoldgettersSide;
      const isGoal = event.eventType === 'goal';
      const homeGoals =
        isGoal && isHomeSide ? acc.homeGoals + 1 : acc.homeGoals;
      const awayGoals =
        isGoal && !isHomeSide ? acc.awayGoals + 1 : acc.awayGoals;
      const runningScore = isGoal ? `${homeGoals}–${awayGoals}` : null;
      const cardTone = getCardToneForEvent(event.eventType);

      const label = isGoal
        ? (event.playerName ??
          (isGoldgettersSide ? 'Goldgetters' : opponentName))
        : (event.playerName ?? describeMatchEvent(event));

      const sublabel = isGoal
        ? event.assistPlayerName
        : EVENT_TYPE_LABELS[event.eventType];

      return {
        homeGoals,
        awayGoals,
        entries: [
          ...acc.entries,
          {
            event,
            side: isHomeSide ? 'left' : 'right',
            runningScore,
            label,
            sublabel,
            cardTone,
          },
        ],
      };
    },
    { homeGoals: 0, awayGoals: 0, entries: [] },
  ).entries;
}

function renderVenueAddress(address: string | null, mapHref: string | null) {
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

function computeHeadToHeadStats(
  headToHead: NonNullable<PublicMatchDetail['headToHead']>,
) {
  return headToHead.reduce(
    (acc, item) => {
      const result = computeOutcome({
        ...item,
        venue: null,
        appearances: [],
        events: [],
      });
      return {
        played: acc.played + 1,
        wins: acc.wins + (result === 'W' ? 1 : 0),
        draws: acc.draws + (result === 'G' ? 1 : 0),
        losses: acc.losses + (result === 'V' ? 1 : 0),
      };
    },
    { played: 0, wins: 0, draws: 0, losses: 0 },
  );
}

function sortAppearances(appearances: PublicMatchDetail['appearances']) {
  return [...appearances].sort((first, second) => {
    if (first.shirtNumber !== null && second.shirtNumber !== null) {
      if (first.shirtNumber !== second.shirtNumber) {
        return first.shirtNumber - second.shirtNumber;
      }
    } else if (first.shirtNumber !== null) {
      return -1;
    } else if (second.shirtNumber !== null) {
      return 1;
    }
    return first.name.localeCompare(second.name, 'nl');
  });
}

function getTimelineAvatar(
  entry: TimelineEntry,
  playerImageByName: Map<
    string,
    PublicMatchDetail['appearances'][number]['image']
  >,
) {
  if (entry.event.eventType !== 'goal' || !entry.event.playerName) {
    return null;
  }
  return (
    <MediaFrame
      variant="avatar"
      image={playerImageByName.get(entry.event.playerName) ?? null}
      fallbackLabel={getTeamInitials(entry.event.playerName)}
    />
  );
}

function getBackHref(seasonName: string | null | undefined) {
  return seasonName
    ? `/wedstrijden?seizoen=${encodeURIComponent(seasonName)}`
    : '/wedstrijden';
}

function getOutcomePct(count: number, total: number) {
  return (count / total) * 100;
}

function MatchHeadToHeadSection({
  headToHead,
  headToHeadStats,
  opponentName,
  opponentHref,
}: {
  headToHead: NonNullable<PublicMatchDetail['headToHead']>;
  headToHeadStats: ReturnType<typeof computeHeadToHeadStats>;
  opponentName: string;
  opponentHref: string | null;
}) {
  if (headToHead.length === 0 && headToHeadStats.played === 0) {
    return null;
  }
  return (
    <section aria-labelledby="match-h2h-heading">
      <GoldgettersCard variant="default" density="compact">
        <GoldgettersCardHeader density="compact">
          <GoldgettersToolbar>
            <DisplayTitle asChild size="panel">
              <h2 id="match-h2h-heading">Onderlinge uitslagen</h2>
            </DisplayTitle>
            <GoldgettersBadge tone="gold">
              {headToHeadStats.played}{' '}
              {headToHeadStats.played === 1 ? 'confrontatie' : 'confrontaties'}
            </GoldgettersBadge>
          </GoldgettersToolbar>
          <BodyText size="detail" tone="muted">
            Onderlinge confrontaties tussen ZVC Goldgetters en{' '}
            {opponentHref ? (
              <MatchOpponentLink href={opponentHref}>
                {opponentName}
              </MatchOpponentLink>
            ) : (
              opponentName
            )}
            .
          </BodyText>
        </GoldgettersCardHeader>
        <GoldgettersCardContent spacing="compact">
          <GoldgettersStack gap="md">
            {headToHeadStats.played > 0 ? (
              <GoldgettersStack gap="sm">
                <MatchOutcomeBar
                  ariaLabel={`${headToHeadStats.wins} keer winst Goldgetters, ${headToHeadStats.draws} gelijk, ${headToHeadStats.losses} keer winst ${opponentName} van de ${headToHeadStats.played} confrontaties`}
                  winPct={getOutcomePct(
                    headToHeadStats.wins,
                    headToHeadStats.played,
                  )}
                  drawPct={getOutcomePct(
                    headToHeadStats.draws,
                    headToHeadStats.played,
                  )}
                  lossPct={getOutcomePct(
                    headToHeadStats.losses,
                    headToHeadStats.played,
                  )}
                />
                <MatchOutcomeLegend>
                  <GoldgettersBadge tone="success">
                    {headToHeadStats.wins} W
                  </GoldgettersBadge>
                  <GoldgettersBadge tone="gold">
                    {headToHeadStats.draws} G
                  </GoldgettersBadge>
                  <GoldgettersBadge tone="danger">
                    {headToHeadStats.losses} V
                  </GoldgettersBadge>
                </MatchOutcomeLegend>
              </GoldgettersStack>
            ) : null}
            {headToHead.length > 0 ? (
              <HeadToHeadTable
                matches={headToHead}
                opponentName={opponentName}
                opponentHref={opponentHref}
              />
            ) : null}
          </GoldgettersStack>
        </GoldgettersCardContent>
      </GoldgettersCard>
    </section>
  );
}

function MatchVenueSection({
  venue,
  mapHref,
}: {
  venue: PublicMatchDetail['venue'];
  mapHref: string | null;
}) {
  if (!venue) {
    return null;
  }
  return (
    <MatchVenueAside id="locatie" aria-labelledby="match-venue-heading">
      <GoldgettersCard variant="default" density="compact">
        <GoldgettersCardHeader density="compact">
          <DisplayTitle asChild size="panel">
            <h2 id="match-venue-heading">Locatie</h2>
          </DisplayTitle>
        </GoldgettersCardHeader>
        <GoldgettersCardContent spacing="compact">
          <GoldgettersStack gap="sm">
            <GoldgettersCard variant="flushWarm">
              <MediaFrame
                variant="venueHero"
                image={venue.image}
                fallbackLabel={getTeamInitials(venue.name)}
              />
            </GoldgettersCard>
            <GoldgettersToolbarGroup>
              <BodyText size="detail" tone="muted">
                {venue.name}
              </BodyText>
              {renderVenueAddress(venue.address, mapHref)}
            </GoldgettersToolbarGroup>
          </GoldgettersStack>
        </GoldgettersCardContent>
      </GoldgettersCard>
    </MatchVenueAside>
  );
}

function MatchCardsSection({ cardEvents }: { cardEvents: PublicMatchEvent[] }) {
  if (cardEvents.length === 0) {
    return null;
  }
  return (
    <section aria-labelledby="match-cards-heading">
      <GoldgettersCard variant="default" density="compact">
        <GoldgettersCardHeader density="compact">
          <GoldgettersToolbar>
            <DisplayTitle asChild size="panel">
              <h2 id="match-cards-heading">Kaarten</h2>
            </DisplayTitle>
            <GoldgettersBadge tone="subtle">
              {cardEvents.length}
            </GoldgettersBadge>
          </GoldgettersToolbar>
        </GoldgettersCardHeader>
        <GoldgettersCardContent spacing="compact">
          <MatchTimeline>
            {cardEvents.map((event) => (
              <MatchTimelineItem key={event.id} tone="neutral">
                <MatchCardDot
                  tone={event.eventType === 'yellow-card' ? 'yellow' : 'red'}
                />
                <BodyText size="detail">
                  {event.playerName ?? describeMatchEvent(event)} —{' '}
                  {EVENT_TYPE_LABELS[event.eventType]}
                </BodyText>
                {event.minute !== null ? (
                  <MonoText>{event.minute}&apos;</MonoText>
                ) : null}
              </MatchTimelineItem>
            ))}
          </MatchTimeline>
        </GoldgettersCardContent>
      </GoldgettersCard>
    </section>
  );
}

function MatchAppearancesSection({
  appearances,
}: {
  appearances: PublicMatchDetail['appearances'];
}) {
  return (
    <section aria-labelledby="match-appearances-heading">
      <GoldgettersCard variant="default" density="compact">
        <GoldgettersCardHeader density="compact">
          <GoldgettersToolbar>
            <DisplayTitle asChild size="panel">
              <h2 id="match-appearances-heading">Ploeg</h2>
            </DisplayTitle>
            <GoldgettersBadge tone="subtle">
              {appearances.length}{' '}
              {appearances.length === 1 ? 'speler' : 'spelers'}
            </GoldgettersBadge>
          </GoldgettersToolbar>
        </GoldgettersCardHeader>
        <GoldgettersCardContent spacing="compact">
          {appearances.length === 0 ? (
            <BodyText size="base" tone="muted">
              Geen opstelling beschikbaar.
            </BodyText>
          ) : (
            <GoldgettersGrid columns="twoSm" gap="sm">
              {sortAppearances(appearances).map((player) => (
                <MatchPlayerChipLink
                  key={String(player.id)}
                  href={`/team/${player.id}`}
                >
                  <MediaFrame
                    variant="avatar"
                    image={player.image ?? null}
                    fallbackLabel={getTeamInitials(player.name)}
                  />
                  <BodyText size="detail">{player.name}</BodyText>
                  {player.shirtNumber !== null ? (
                    <ShirtNumberBadge number={player.shirtNumber} />
                  ) : null}
                </MatchPlayerChipLink>
              ))}
            </GoldgettersGrid>
          )}
        </GoldgettersCardContent>
      </GoldgettersCard>
    </section>
  );
}

function MatchTimelineSection({
  timelineEntries,
  homeName,
  homeImage,
  homeHref,
  awayName,
  awayImage,
  awayHref,
  playerImageByName,
  homeScore,
  awayScore,
}: {
  timelineEntries: TimelineEntry[];
  homeName: string;
  homeImage: PublicMatchDetail['homeTeamImage'];
  homeHref: string | null;
  awayName: string;
  awayImage: PublicMatchDetail['awayTeamImage'];
  awayHref: string | null;
  playerImageByName: Map<
    string,
    PublicMatchDetail['appearances'][number]['image']
  >;
  homeScore: number | null;
  awayScore: number | null;
}) {
  const hasScore = homeScore !== null && awayScore !== null;
  const firstHalfEntries = timelineEntries.filter(
    (entry) => entry.event.minute !== null && entry.event.minute <= 25,
  );
  const secondHalfEntries = timelineEntries.filter(
    (entry) => entry.event.minute === null || entry.event.minute > 25,
  );
  const showHalfTimeDivider =
    firstHalfEntries.length > 0 &&
    secondHalfEntries.some((entry) => entry.event.minute !== null);
  const halfTimeScore = firstHalfEntries.reduce(
    (acc, entry) => {
      if (entry.event.eventType !== 'goal') {
        return acc;
      }
      return entry.side === 'left'
        ? { ...acc, home: acc.home + 1 }
        : { ...acc, away: acc.away + 1 };
    },
    { home: 0, away: 0 },
  );

  const totalTimelineScore = timelineEntries.reduce(
    (acc, entry) => {
      if (entry.event.eventType !== 'goal') {
        return acc;
      }
      return entry.side === 'left'
        ? { ...acc, home: acc.home + 1 }
        : { ...acc, away: acc.away + 1 };
    },
    { home: 0, away: 0 },
  );
  const hasUnattributedGoal = timelineEntries.some(
    (entry) =>
      entry.event.eventType === 'goal' &&
      entry.event.ownGoal === 'none' &&
      entry.event.playerName === null,
  );
  const hasScoreMismatch =
    hasScore &&
    hasUnattributedGoal &&
    (totalTimelineScore.home !== homeScore ||
      totalTimelineScore.away !== awayScore);

  const timelineContent = (() => {
    if (timelineEntries.length === 0) {
      return (
        <BodyText size="base" tone="muted">
          Geen wedstrijdgebeurtenissen geregistreerd.
        </BodyText>
      );
    }
    if (hasScoreMismatch) {
      return (
        <GoldgettersStack gap="sm">
          <BodyText size="base" tone="muted">
            Het doelpuntenverloop kan niet betrouwbaar worden getoond omdat niet
            alle doelpunten aan een ploeg zijn gekoppeld.
          </BodyText>
          <MatchCenteredTimelineDivider
            label={`Eindstand ${homeScore} - ${awayScore}`}
          />
        </GoldgettersStack>
      );
    }
    return (
      <MatchCenteredTimeline
        leftLabel={homeName}
        leftHref={homeHref}
        leftIcon={
          <MediaFrame
            variant="crestSmall"
            image={
              homeImage
                ? { ...homeImage, alt: homeHref ? '' : homeImage.alt }
                : null
            }
            fallbackLabel={getTeamInitials(homeName)}
          />
        }
        rightLabel={awayName}
        rightHref={awayHref}
        rightIcon={
          <MediaFrame
            variant="crestSmall"
            image={
              awayImage
                ? { ...awayImage, alt: awayHref ? '' : awayImage.alt }
                : null
            }
            fallbackLabel={getTeamInitials(awayName)}
          />
        }
      >
        {firstHalfEntries.map((entry) => (
          <MatchCenteredTimelineRow
            key={entry.event.id}
            side={entry.side}
            minute={entry.event.minute}
            runningScore={entry.runningScore}
            avatar={getTimelineAvatar(entry, playerImageByName)}
            label={entry.label}
            labelHref={
              entry.event.playerId ? `/team/${entry.event.playerId}` : null
            }
            sublabel={entry.sublabel}
            sublabelHref={
              entry.event.eventType === 'goal' && entry.event.assistPlayerId
                ? `/team/${entry.event.assistPlayerId}`
                : null
            }
            cardTone={entry.cardTone}
          />
        ))}
        {showHalfTimeDivider ? (
          <MatchCenteredTimelineDivider
            label={`Rust ${halfTimeScore.home} - ${halfTimeScore.away}`}
          />
        ) : null}
        {secondHalfEntries.map((entry) => (
          <MatchCenteredTimelineRow
            key={entry.event.id}
            side={entry.side}
            minute={entry.event.minute}
            runningScore={entry.runningScore}
            avatar={getTimelineAvatar(entry, playerImageByName)}
            label={entry.label}
            labelHref={
              entry.event.playerId ? `/team/${entry.event.playerId}` : null
            }
            sublabel={entry.sublabel}
            sublabelHref={
              entry.event.eventType === 'goal' && entry.event.assistPlayerId
                ? `/team/${entry.event.assistPlayerId}`
                : null
            }
            cardTone={entry.cardTone}
          />
        ))}
        {hasScore ? (
          <MatchCenteredTimelineDivider
            label={`Eindstand ${homeScore} - ${awayScore}`}
          />
        ) : null}
      </MatchCenteredTimeline>
    );
  })();

  return (
    <section aria-labelledby="match-events-heading">
      <GoldgettersCard variant="default" density="compact">
        <GoldgettersCardHeader density="compact">
          <DisplayTitle asChild size="panel">
            <h2 id="match-events-heading">Tijdlijn</h2>
          </DisplayTitle>
        </GoldgettersCardHeader>
        <GoldgettersCardContent spacing="compact">
          {timelineContent}
        </GoldgettersCardContent>
      </GoldgettersCard>
    </section>
  );
}

function renderLeagueMeta(match: PublicMatchDetail) {
  if (match.leagueLogo) {
    return (
      <GoldgettersToolbarGroup>
        <MatchLeagueLogo
          src={match.leagueLogo.src}
          alt={match.leagueLogo.alt || match.leagueName || 'Liga'}
          title={match.leagueName ?? match.leagueLogo.alt}
        />
        {match.leagueName ? (
          <BodyText size="detail" tone="muted">
            {match.leagueName}
          </BodyText>
        ) : null}
      </GoldgettersToolbarGroup>
    );
  }
  if (match.leagueName) {
    return (
      <BodyText size="detail" tone="muted">
        {match.leagueName}
      </BodyText>
    );
  }
  return null;
}

function MatchScoreboardMeta({
  match,
  formattedDate,
}: {
  match: PublicMatchDetail;
  formattedDate: string;
}) {
  const leagueNode = renderLeagueMeta(match);
  return (
    <MatchMetaBar>
      {leagueNode}
      {match.leagueName && match.seasonName ? <MatchMetaSeparator /> : null}
      {match.seasonName ? (
        <BodyText size="detail" tone="muted">
          {match.seasonName}
        </BodyText>
      ) : null}
      {match.leagueName || match.seasonName ? <MatchMetaSeparator /> : null}
      <MatchMetaDate>
        <time dateTime={match.date}>{formattedDate}</time>
      </MatchMetaDate>
      {match.venue?.name ? (
        <>
          <MatchMetaSeparator />
          <MatchMetaVenueLink
            href="#locatie"
            aria-label={`Locatie: ${match.venue.name}`}
            title={`Locatie: ${match.venue.name}`}
          >
            <MapPin size={14} aria-hidden="true" />
            {match.venue.name}
          </MatchMetaVenueLink>
        </>
      ) : null}
    </MatchMetaBar>
  );
}

function resolveMatchTeamLinks(
  match: PublicMatchDetail,
  isHomeGoldgetters: boolean,
) {
  const opponentHref =
    match.opponentSlug || match.opponentId
      ? buildOpponentStatsHref({
          id: match.opponentId ?? '',
          slug: match.opponentSlug,
        })
      : null;
  const homeTeamHref = match.homeTeamName
    ? (buildPublicTeamHref({
        name: match.homeTeamName,
        id: match.homeTeamId,
        slug: match.homeTeamSlug,
      }) ?? (isHomeGoldgetters ? null : opponentHref))
    : null;
  const awayTeamHref = match.awayTeamName
    ? (buildPublicTeamHref({
        name: match.awayTeamName,
        id: match.awayTeamId,
        slug: match.awayTeamSlug,
      }) ?? (isHomeGoldgetters ? opponentHref : null))
    : null;

  return { opponentHref, homeTeamHref, awayTeamHref };
}

export function MatchDetail({ match }: { match: PublicMatchDetail }) {
  const homeName = match.homeTeamName ?? 'Thuisploeg';
  const awayName = match.awayTeamName ?? 'Bezoekers';
  const isHomeGoldgetters = isGoldgettersTeam(
    match.homeTeamName,
    match.homeTeamSlug ?? null,
  );
  const isAwayGoldgetters = isGoldgettersTeam(
    match.awayTeamName,
    match.awayTeamSlug ?? null,
  );
  const opponentName = isHomeGoldgetters ? awayName : homeName;
  const { opponentHref, homeTeamHref, awayTeamHref } = resolveMatchTeamLinks(
    match,
    isHomeGoldgetters,
  );
  const heading = formatMatchTeams(match);
  const outcome = computeOutcome(match);
  const formattedDate =
    formatDate(match.date, {
      dateStyle: 'medium',
      timeStyle: 'short',
    }) ?? match.date;
  const mapHref = match.venue ? getVenueMapUrl(match.venue) : null;
  const playerImageByName = new Map(
    match.appearances.map((player) => [player.name, player.image ?? null]),
  );
  const timelineEntries = buildTimelineEntries(
    match.events,
    opponentName,
    isHomeGoldgetters,
  );
  const cardEvents = match.events.filter(
    (event) =>
      event.eventType === 'yellow-card' || event.eventType === 'red-card',
  );
  const topScorers = buildTopScorers(match.events);
  const headToHead = match.headToHead ?? [];
  const headToHeadStats = computeHeadToHeadStats(headToHead);
  const backHref = getBackHref(match.seasonName);

  return (
    <GoldgettersStage>
      <GoldgettersContainer spacing="sm" width="editorial">
        <GoldgettersStack gap="xl">
          <GoldgettersStack gap="lg">
            <GoldgettersToolbar>
              <Breadcrumb>
                <BreadcrumbList>
                  <BreadcrumbItem>
                    <BreadcrumbLink asChild>
                      <MatchesBackLink fallbackHref={backHref} />
                    </BreadcrumbLink>
                  </BreadcrumbItem>
                  <BreadcrumbSeparator />
                  <BreadcrumbItem>
                    <BreadcrumbPage>{heading}</BreadcrumbPage>
                  </BreadcrumbItem>
                </BreadcrumbList>
              </Breadcrumb>
            </GoldgettersToolbar>

            <GoldgettersCard variant="warm">
              <GoldgettersCardContent>
                <GoldgettersStack gap="lg">
                  <MatchScoreboard>
                    {homeTeamHref ? (
                      <MatchTeamLink
                        href={homeTeamHref}
                        layout="scoreboard"
                        align="right"
                      >
                        <MediaFrame
                          variant="crest"
                          image={
                            match.homeTeamImage
                              ? { ...match.homeTeamImage, alt: '' }
                              : null
                          }
                          fallbackLabel={getTeamInitials(homeName)}
                        />
                        <DisplayTitle asChild size="panel">
                          <MatchTeamLinkLabel isGoldgetters={isHomeGoldgetters}>
                            {homeName}
                          </MatchTeamLinkLabel>
                        </DisplayTitle>
                      </MatchTeamLink>
                    ) : (
                      <MatchScoreboardSide align="right">
                        <MediaFrame
                          variant="crest"
                          image={match.homeTeamImage}
                          fallbackLabel={getTeamInitials(homeName)}
                        />
                        <DisplayTitle size="panel">{homeName}</DisplayTitle>
                      </MatchScoreboardSide>
                    )}

                    <MatchScoreboardCenter>
                      {match.homeScore !== null && match.awayScore !== null ? (
                        <MatchScoreboardScore
                          homeScore={match.homeScore}
                          awayScore={match.awayScore}
                          ariaLabel={heading}
                          badge={
                            outcome ? (
                              <MatchResultBadge outcome={outcome} />
                            ) : undefined
                          }
                        />
                      ) : (
                        <>
                          <MatchScoreboardValue aria-label={heading}>
                            vs
                          </MatchScoreboardValue>
                          <GoldgettersBadge tone="subtle">
                            {getNoScoreStatusLabel(match.date)}
                          </GoldgettersBadge>
                        </>
                      )}
                    </MatchScoreboardCenter>

                    {awayTeamHref ? (
                      <MatchTeamLink
                        href={awayTeamHref}
                        layout="scoreboard"
                        align="left"
                      >
                        <MediaFrame
                          variant="crest"
                          image={
                            match.awayTeamImage
                              ? { ...match.awayTeamImage, alt: '' }
                              : null
                          }
                          fallbackLabel={getTeamInitials(awayName)}
                        />
                        <DisplayTitle asChild size="panel">
                          <MatchTeamLinkLabel isGoldgetters={isAwayGoldgetters}>
                            {awayName}
                          </MatchTeamLinkLabel>
                        </DisplayTitle>
                      </MatchTeamLink>
                    ) : (
                      <MatchScoreboardSide align="left">
                        <MediaFrame
                          variant="crest"
                          image={match.awayTeamImage}
                          fallbackLabel={getTeamInitials(awayName)}
                        />
                        <DisplayTitle size="panel">{awayName}</DisplayTitle>
                      </MatchScoreboardSide>
                    )}
                  </MatchScoreboard>

                  <MatchScoreboardMeta
                    match={match}
                    formattedDate={formattedDate}
                  />
                </GoldgettersStack>
              </GoldgettersCardContent>
            </GoldgettersCard>
          </GoldgettersStack>

          <GoldgettersGrid columns="contentAside" gap="xl">
            <GoldgettersStack gap="lg">
              <MatchVenueSection venue={match.venue} mapHref={mapHref} />

              <MatchHeadToHeadSection
                headToHead={headToHead}
                headToHeadStats={headToHeadStats}
                opponentName={opponentName}
                opponentHref={opponentHref}
              />
            </GoldgettersStack>

            <GoldgettersStack gap="lg">
              <MatchAppearancesSection appearances={match.appearances} />

              <MatchTimelineSection
                timelineEntries={timelineEntries}
                homeName={homeName}
                homeImage={match.homeTeamImage}
                homeHref={homeTeamHref}
                awayName={awayName}
                awayImage={match.awayTeamImage}
                awayHref={awayTeamHref}
                playerImageByName={playerImageByName}
                homeScore={match.homeScore}
                awayScore={match.awayScore}
              />

              {topScorers.length > 0 ? (
                <section aria-labelledby="match-topscorers-heading">
                  <GoldgettersCard variant="default" density="compact">
                    <GoldgettersCardHeader density="compact">
                      <DisplayTitle asChild size="panel">
                        <h2 id="match-topscorers-heading">
                          Topschutters in deze match
                        </h2>
                      </DisplayTitle>
                    </GoldgettersCardHeader>
                    <GoldgettersCardContent spacing="compact">
                      <MatchTopScorersTable
                        rows={topScorers.map((scorer) => ({
                          name: scorer.name,
                          href: scorer.playerId
                            ? `/team/${scorer.playerId}`
                            : null,
                          avatar: (
                            <MediaFrame
                              variant="avatar"
                              image={playerImageByName.get(scorer.name) ?? null}
                              fallbackLabel={getTeamInitials(scorer.name)}
                            />
                          ),
                          goals: scorer.goals,
                          assists: scorer.assists,
                          total: scorer.total,
                        }))}
                      />
                    </GoldgettersCardContent>
                  </GoldgettersCard>
                </section>
              ) : null}

              <MatchCardsSection cardEvents={cardEvents} />
            </GoldgettersStack>
          </GoldgettersGrid>
        </GoldgettersStack>
      </GoldgettersContainer>
    </GoldgettersStage>
  );
}
