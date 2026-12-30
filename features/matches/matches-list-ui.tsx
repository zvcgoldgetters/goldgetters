'use client';

import { isGoldgettersTeam } from '@/lib/matches';
import { getTeamInitials } from '@/lib/text-formatting';
import Link from 'next/link';
import { ArrowRight, Handshake, Shield, Trophy } from 'lucide-react';
import { IntroWithActionRow } from '@/components/goldgetters/design/action-menu';
import {
  GoldgettersBadge,
  MatchResultBadge,
} from '@/components/goldgetters/design/badge';
import {
  GoldgettersCard,
  GoldgettersCardContent,
  MatchCardLink,
} from '@/components/goldgetters/design/card';
import {
  DesktopTableFrame,
  HiddenTableCaption,
  MobileCardList,
  RightAlignedCell,
  RightAlignedHead,
  TableFixtureLink,
  TablePrimaryLink,
  WideDataTable,
} from '@/components/goldgetters/design/data-table';
import {
  MatchFixtureCell,
  MatchHeroStrip,
  MatchHeroVersus,
  MatchListLoadingPlaceholder,
  MatchOutcomeBar,
  MatchScoreCell,
  MatchTeamLink,
  MatchTeamLinkLabel,
  MatchTeamSide,
  MatchTypeAvatarFrame,
  VisuallyHidden,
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
import { GoldgettersStack } from '@/components/goldgetters/layout/stack';
import {
  GoldgettersToolbar,
  GoldgettersToolbarGroup,
} from '@/components/goldgetters/layout/toolbar';
import {
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { formatDate } from '@/lib/date-formatting';
import { buildPublicTeamHref } from '@/lib/statistics';
import { AgendaSubscribeMenu } from './agenda-subscribe-menu';
import type { PublicMatchSummary } from './data';
import {
  classifyMatchType,
  computeOutcome,
  formatMatchTeams,
  getMatchTypeTone,
  type MatchTypeCategory,
  STATUS_LABELS,
} from './matches-list-utils';

export function MatchesLoadingSkeleton({
  siteOrigin,
}: {
  siteOrigin?: string;
}) {
  return (
    <GoldgettersStack gap="lg">
      <MatchesIntro siteOrigin={siteOrigin} />
      <GoldgettersStack gap="lg" role="status" aria-label="Wedstrijden laden">
        <MatchListLoadingPlaceholder />
      </GoldgettersStack>
    </GoldgettersStack>
  );
}

function MatchTypeIcon({
  type,
  size = 12,
}: {
  type: MatchTypeCategory;
  size?: number;
}) {
  if (type === 'Beker') {
    return <Trophy size={size} aria-hidden="true" />;
  }
  if (type === 'Vriendschappelijk') {
    return <Handshake size={size} aria-hidden="true" />;
  }
  return <Shield size={size} aria-hidden="true" />;
}

function MatchTypeBadge({ type }: { type: MatchTypeCategory }) {
  return (
    <GoldgettersBadge tone={getMatchTypeTone(type)}>
      <MatchTypeIcon type={type} />
      {type}
    </GoldgettersBadge>
  );
}

function MatchTypeAvatar({
  type,
  logo,
}: {
  type: MatchTypeCategory;
  logo?: { src: string; alt: string } | null;
}) {
  return (
    <MatchTypeAvatarFrame
      label={type}
      tone={type === 'Beker' ? 'gold' : 'subtle'}
    >
      {logo ? (
        <MediaFrame
          variant="crestAvatar"
          image={logo}
          fallbackLabel={type.slice(0, 2).toUpperCase()}
        />
      ) : (
        <MatchTypeIcon type={type} size={15} />
      )}
    </MatchTypeAvatarFrame>
  );
}

function TeamCrest({
  name,
  image,
}: {
  name: string | null;
  image: { src: string; alt: string } | null;
}) {
  return (
    <MediaFrame
      variant="crestSmall"
      image={image}
      fallbackLabel={getTeamInitials(name)}
    />
  );
}

function getMatchHref(id: string | number, seasonFilter?: string) {
  return seasonFilter
    ? `/wedstrijden/${id}?seizoen=${encodeURIComponent(seasonFilter)}`
    : `/wedstrijden/${id}`;
}

function TeamSideContent({
  name,
  image,
  href,
  align,
}: {
  name: string;
  image: { src: string; alt: string } | null;
  href: string | null;
  align: 'left' | 'right';
}) {
  const isGoldgetters = isGoldgettersTeam(name);
  const label = href ? (
    <GoldgettersTeamText isGoldgetters={isGoldgetters}>
      <MatchTeamLinkLabel isGoldgetters={isGoldgetters}>
        {name}
      </MatchTeamLinkLabel>
    </GoldgettersTeamText>
  ) : (
    <GoldgettersTeamText isGoldgetters={isGoldgetters}>
      {name}
    </GoldgettersTeamText>
  );
  const crest = (
    <TeamCrest
      name={name}
      image={image ? { ...image, alt: href ? '' : image.alt } : null}
    />
  );

  if (href) {
    return (
      <MatchTeamLink href={href} layout="side" align={align}>
        {align === 'right' ? (
          <>
            {label}
            {crest}
          </>
        ) : (
          <>
            {crest}
            {label}
          </>
        )}
      </MatchTeamLink>
    );
  }

  return (
    <MatchTeamSide align={align}>
      {align === 'right' ? (
        <>
          {label}
          {crest}
        </>
      ) : (
        <>
          {crest}
          {label}
        </>
      )}
    </MatchTeamSide>
  );
}

export function NextMatchBanner({
  match,
  seasonFilter,
}: {
  match: PublicMatchSummary;
  seasonFilter?: string;
}) {
  const isHome = isGoldgettersTeam(match.homeTeamName);
  const homeName = match.homeTeamName ?? 'Thuisploeg';
  const awayName = match.awayTeamName ?? 'Uitploeg';
  const homeHref = match.homeTeamName
    ? buildPublicTeamHref({
        name: match.homeTeamName,
        id: match.homeTeamId,
        slug: match.homeTeamSlug,
      })
    : null;
  const awayHref = match.awayTeamName
    ? buildPublicTeamHref({
        name: match.awayTeamName,
        id: match.awayTeamId,
        slug: match.awayTeamSlug,
      })
    : null;

  return (
    <section aria-label="Volgende wedstrijd">
      <MatchHeroStrip>
        <GoldgettersStack gap="sm">
          <SectionLabel>Volgende wedstrijd</SectionLabel>
          <BodyText size="detail" tone="muted">
            <time dateTime={match.date}>
              {formatDate(match.date, {
                dateStyle: 'medium',
                timeStyle: 'short',
              }) ?? match.date}
            </time>
          </BodyText>
          {match.venueName ? (
            <BodyText size="detail" tone="muted">
              {match.venueName}
            </BodyText>
          ) : null}
        </GoldgettersStack>

        <MatchHeroVersus>
          <TeamSideContent
            name={homeName}
            image={match.homeTeamImage}
            href={homeHref}
            align="right"
          />
          <MonoText>vs</MonoText>
          <TeamSideContent
            name={awayName}
            image={match.awayTeamImage}
            href={awayHref}
            align="left"
          />
        </MatchHeroVersus>

        <GoldgettersToolbarGroup>
          <GoldgettersBadge tone="gold">
            {isHome ? 'Thuiswedstrijd' : 'Uitwedstrijd'}
          </GoldgettersBadge>
          <InlineActionLink asChild>
            <Link
              href={getMatchHref(match.id, seasonFilter)}
              aria-label={`Details: ${formatMatchTeams(match)}`}
            >
              Details
              <ArrowRight size={14} aria-hidden="true" />
            </Link>
          </InlineActionLink>
        </GoldgettersToolbarGroup>
      </MatchHeroStrip>
    </section>
  );
}

export function ArchivedSeasonBanner({
  seasonId,
  seasonName,
  scopeLabel,
  playedMatches,
}: {
  seasonId?: string | null;
  seasonName: string;
  scopeLabel?: string | null;
  playedMatches: PublicMatchSummary[];
}) {
  const summary = playedMatches.reduce(
    (acc, match) => {
      const outcome = computeOutcome(match);
      const isHome = isGoldgettersTeam(match.homeTeamName);
      const hasScores = match.homeScore !== null && match.awayScore !== null;
      const homeScore = hasScores ? (match.homeScore ?? 0) : 0;
      const awayScore = hasScores ? (match.awayScore ?? 0) : 0;
      const matchGoalsFor = isHome ? homeScore : awayScore;
      const matchGoalsAgainst = isHome ? awayScore : homeScore;
      return {
        wins: acc.wins + (outcome === 'W' ? 1 : 0),
        draws: acc.draws + (outcome === 'G' ? 1 : 0),
        losses: acc.losses + (outcome === 'V' ? 1 : 0),
        goalsFor: acc.goalsFor + matchGoalsFor,
        goalsAgainst: acc.goalsAgainst + matchGoalsAgainst,
      };
    },
    { wins: 0, draws: 0, losses: 0, goalsFor: 0, goalsAgainst: 0 },
  );

  const totalOutcomes = summary.wins + summary.draws + summary.losses;
  const winPct =
    totalOutcomes > 0 ? Math.round((summary.wins / totalOutcomes) * 100) : 0;
  const drawPct =
    totalOutcomes > 0 ? Math.round((summary.draws / totalOutcomes) * 100) : 0;
  const lossPct = totalOutcomes > 0 ? Math.max(0, 100 - winPct - drawPct) : 0;
  const seasonLabel = `Seizoen ${seasonName}`;

  return (
    <section aria-label="Afgesloten seizoen">
      <MatchHeroStrip>
        <GoldgettersStack gap="sm">
          <SectionLabel>
            {scopeLabel
              ? `Afgesloten seizoen · ${scopeLabel}`
              : 'Afgesloten seizoen'}
          </SectionLabel>
          <DisplayTitle size="panel">{seasonLabel}</DisplayTitle>
          <MonoText>
            {playedMatches.length} gespeeld · {summary.goalsFor}–
            {summary.goalsAgainst}
          </MonoText>
        </GoldgettersStack>

        <GoldgettersStack gap="sm">
          {totalOutcomes > 0 ? (
            <MatchOutcomeBar
              ariaLabel={`Resultaten ${seasonLabel}: ${summary.wins} winst, ${summary.draws} gelijkspel, ${summary.losses} verlies`}
              winPct={winPct}
              drawPct={drawPct}
              lossPct={lossPct}
            />
          ) : null}
          <GoldgettersToolbarGroup>
            <GoldgettersBadge tone="success">{summary.wins} W</GoldgettersBadge>
            <GoldgettersBadge tone="gold">{summary.draws} G</GoldgettersBadge>
            <GoldgettersBadge tone="danger">
              {summary.losses} V
            </GoldgettersBadge>
          </GoldgettersToolbarGroup>
        </GoldgettersStack>

        <InlineActionLink asChild>
          <Link
            href={
              seasonId
                ? `/statistieken/${encodeURIComponent(seasonId)}`
                : '/statistieken'
            }
          >
            Statistieken
            <ArrowRight size={14} aria-hidden="true" />
          </Link>
        </InlineActionLink>
      </MatchHeroStrip>
    </section>
  );
}

function MatchStatusOnly({ match }: { match: PublicMatchSummary }) {
  if (match.homeScore !== null && match.awayScore !== null) {
    const outcome = computeOutcome(match);
    return outcome ? <MatchResultBadge outcome={outcome} /> : null;
  }
  if (match.status !== 'played') {
    return (
      <GoldgettersBadge tone="subtle">
        {STATUS_LABELS[match.status]}
      </GoldgettersBadge>
    );
  }
  return null;
}

function MatchOutcome({ match }: { match: PublicMatchSummary }) {
  if (match.homeScore !== null && match.awayScore !== null) {
    const outcome = computeOutcome(match);
    const score = `${match.homeScore} - ${match.awayScore}`;
    return (
      <MatchScoreCell>
        <MonoText>{score}</MonoText>
        {outcome ? <MatchResultBadge outcome={outcome} /> : null}
      </MatchScoreCell>
    );
  }
  if (match.status !== 'played') {
    return (
      <GoldgettersBadge tone="subtle">
        {STATUS_LABELS[match.status]}
      </GoldgettersBadge>
    );
  }
  return null;
}

function MatchScoreOnly({ match }: { match: PublicMatchSummary }) {
  if (match.homeScore === null || match.awayScore === null) {
    return null;
  }
  return (
    <MatchScoreCell>
      <MonoText>
        {match.homeScore} - {match.awayScore}
      </MonoText>
    </MatchScoreCell>
  );
}

function MatchRowCard({
  match,
  showMatchOutcome,
  seasonFilter,
}: {
  match: PublicMatchSummary;
  showMatchOutcome: boolean;
  seasonFilter?: string;
}) {
  const matchType = classifyMatchType(match);
  const matchHref = getMatchHref(match.id, seasonFilter);
  const hasScore =
    showMatchOutcome && match.homeScore !== null && match.awayScore !== null;

  return (
    <MatchCardLink
      href={matchHref}
      ariaLabel={`Wedstrijd ${formatMatchTeams(match)} op ${formatDate(match.date, { dateStyle: 'medium', timeStyle: 'short' }) ?? match.date}`}
    >
      <GoldgettersCard variant="outlined">
        <GoldgettersCardContent spacing="compact">
          <GoldgettersStack gap="sm">
            <GoldgettersToolbarGroup>
              <MatchTypeBadge type={matchType} />
              <BodyText size="detail" tone="muted">
                <time dateTime={match.date}>
                  {formatDate(match.date, {
                    dateStyle: 'medium',
                    timeStyle: 'short',
                  }) ?? match.date}
                </time>
              </BodyText>
            </GoldgettersToolbarGroup>
            <DisplayTitle asChild size="detail">
              <h3>{formatMatchTeams(match)}</h3>
            </DisplayTitle>
            <GoldgettersToolbar>
              <BodyText size="detail" tone="muted">
                {match.venueName ?? 'Locatie nog te bepalen'}
              </BodyText>
              {hasScore ? (
                <MatchOutcome match={match} />
              ) : (
                <GoldgettersToolbarGroup>
                  {showMatchOutcome ? <MatchOutcome match={match} /> : null}
                </GoldgettersToolbarGroup>
              )}
            </GoldgettersToolbar>
          </GoldgettersStack>
        </GoldgettersCardContent>
      </GoldgettersCard>
    </MatchCardLink>
  );
}

function FixtureCellContent({
  match,
  homeName,
  awayName,
  matchHref,
}: {
  match: PublicMatchSummary;
  homeName: string;
  awayName: string | null;
  matchHref: string;
}) {
  if (!awayName) {
    return (
      <TablePrimaryLink href={matchHref}>
        {formatMatchTeams(match)}
      </TablePrimaryLink>
    );
  }
  return (
    <TableFixtureLink href={matchHref}>
      <MatchFixtureCell>
        <MatchTeamSide align="right">
          <GoldgettersTeamText isGoldgetters={isGoldgettersTeam(homeName)}>
            {homeName}
          </GoldgettersTeamText>
          <TeamCrest name={homeName} image={match.homeTeamImage} />
        </MatchTeamSide>
        <MonoText>-</MonoText>
        <MatchTeamSide align="left">
          <TeamCrest name={awayName} image={match.awayTeamImage} />
          <GoldgettersTeamText isGoldgetters={isGoldgettersTeam(awayName)}>
            {awayName}
          </GoldgettersTeamText>
        </MatchTeamSide>
      </MatchFixtureCell>
    </TableFixtureLink>
  );
}

export function MatchGroup({
  headingId,
  title,
  countTone,
  emptyMessage,
  matches,
  showMatchOutcome,
  seasonFilter,
}: {
  headingId: string;
  title: string;
  countTone: 'gold' | 'subtle';
  emptyMessage: string;
  matches: PublicMatchSummary[];
  showMatchOutcome: boolean;
  seasonFilter?: string;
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
                <MatchRowCard
                  key={String(match.id)}
                  match={match}
                  showMatchOutcome={showMatchOutcome}
                  seasonFilter={seasonFilter}
                />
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
                    {showMatchOutcome ? (
                      <>
                        <RightAlignedHead>Uitslag</RightAlignedHead>
                        <TableHead>
                          <VisuallyHidden>Status</VisuallyHidden>
                        </TableHead>
                      </>
                    ) : null}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {matches.map((match) => {
                    const homeName = match.homeTeamName ?? match.title;
                    const awayName = match.awayTeamName;
                    const matchHref = getMatchHref(match.id, seasonFilter);
                    const formattedDate =
                      formatDate(match.date, {
                        dateStyle: 'medium',
                        timeStyle: 'short',
                      }) ?? match.date;
                    return (
                      <TableRow key={String(match.id)}>
                        <TableCell>
                          <MatchTypeAvatar
                            type={classifyMatchType(match)}
                            logo={match.leagueLogo}
                          />
                        </TableCell>
                        <TableCell>
                          <BodyText size="detail" tone="muted">
                            <time dateTime={match.date}>{formattedDate}</time>
                          </BodyText>
                        </TableCell>
                        <TableCell>
                          <FixtureCellContent
                            match={match}
                            homeName={homeName}
                            awayName={awayName}
                            matchHref={matchHref}
                          />
                        </TableCell>
                        <TableCell>
                          {match.venueName ?? 'Nog te bepalen'}
                        </TableCell>
                        {showMatchOutcome ? (
                          <>
                            <RightAlignedCell>
                              <MatchScoreOnly match={match} />
                            </RightAlignedCell>
                            <TableCell>
                              <MatchStatusOnly match={match} />
                            </TableCell>
                          </>
                        ) : null}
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

export function MatchesIntro({
  siteOrigin = 'https://goldgetters.be',
}: {
  siteOrigin?: string;
}) {
  return (
    <IntroWithActionRow>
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
      <AgendaSubscribeMenu siteOrigin={siteOrigin} />
    </IntroWithActionRow>
  );
}
