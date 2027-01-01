import {
  GoldgettersToolbar,
  GoldgettersToolbarGroup,
} from '@/components/goldgetters/layout/toolbar';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { nl } from '@/lib/i18n/nl';
import { formatDate } from '@/lib/date-formatting';
import { getInitials, getTeamInitials } from '@/lib/text-formatting';
import {
  GoldgettersBadge,
  MatchResultBadge,
} from '@/components/goldgetters/design/badge';
import { GoldgettersButton } from '@/components/goldgetters/design/button';
import {
  MatchCenterGrid,
  MatchCrestRing,
  MatchFooter,
  MatchScoreBlock,
  MatchScoreValue,
  MatchSidePanel,
  MatchSideStack,
  MatchSpotlightCard,
  MatchTeam,
  MatchTeamName,
  MatchVersus,
  ScorerItem,
  ScorersList,
  UpcomingItem,
  UpcomingList,
  UpcomingSection,
} from '@/components/goldgetters/design/match-center';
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
  SectionLabel,
} from '@/components/goldgetters/design/typography';
import { isGoldgettersTeam } from '@/lib/matches';
import type { PublicMatchSummary } from '@/features/matches/data';
import type { HomePageData } from './home-selectors';

function formatScorerSummary(goals: number, assists: number): string {
  const copy = nl.frontend.home.matchCenter;
  if (assists > 0) {
    const assistLabel = assists === 1 ? copy.assistSingular : copy.assistsShort;
    return `${goals} ${copy.goalsShort} · ${assists} ${assistLabel}`;
  }
  return `${goals} ${copy.goalsShort}`;
}

function formatShortFixtureDate(date: string): string {
  return (
    formatDate(date, {
      day: '2-digit',
      month: '2-digit',
    }) ?? ''
  );
}

function formatFixtureMeta(match: PublicMatchSummary): string {
  const time = formatDate(match.date, { hour: '2-digit', minute: '2-digit' });
  const parts = [match.venueName, time].filter(Boolean);
  return parts.join(' · ');
}

function getFixtureTitle(match: PublicMatchSummary): string {
  if (match.homeTeamName && match.awayTeamName) {
    return `${match.homeTeamName} – ${match.awayTeamName}`;
  }
  return match.title;
}

function MatchSpotlightContent({ featured }: { featured: PublicMatchSummary }) {
  const copy = nl.frontend.home.matchCenter;
  const isPlayed =
    featured.status === 'played' &&
    featured.homeScore !== null &&
    featured.awayScore !== null;
  const matchDateLabel = formatDate(featured.date, {
    weekday: 'short',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
  const matchTimeLabel = formatDate(featured.date, {
    hour: '2-digit',
    minute: '2-digit',
  });
  const kickoffSummary = [matchDateLabel, matchTimeLabel]
    .filter(Boolean)
    .join(' · ');
  const homeIsGoldgetters = isGoldgettersTeam(featured.homeTeamName);
  const awayIsGoldgetters = isGoldgettersTeam(featured.awayTeamName);

  return (
    <>
      <GoldgettersToolbar>
        <GoldgettersBadge tone="gold">
          {isPlayed ? copy.latestResultBadge : copy.nextMatchBadge}
        </GoldgettersBadge>
        {featured.leagueName ? (
          <GoldgettersBadge tone="subtle">
            {featured.leagueName}
          </GoldgettersBadge>
        ) : null}
      </GoldgettersToolbar>

      <MatchVersus>
        <MatchTeam>
          <MatchCrestRing>
            <MediaFrame
              variant="crest"
              image={featured.homeTeamImage}
              fallbackLabel={getTeamInitials(featured.homeTeamName)}
              fit="container"
            />
          </MatchCrestRing>
          <MatchTeamName isGoldgetters={homeIsGoldgetters}>
            {featured.homeTeamName ?? featured.title}
          </MatchTeamName>
        </MatchTeam>

        <MatchScoreBlock>
          {isPlayed &&
          featured.homeScore !== null &&
          featured.awayScore !== null ? (
            <MatchScoreValue
              homeScore={featured.homeScore}
              awayScore={featured.awayScore}
            />
          ) : (
            <DisplayTitle asChild size="panel">
              <span>vs</span>
            </DisplayTitle>
          )}
          {kickoffSummary ? <MonoText>{kickoffSummary}</MonoText> : null}
        </MatchScoreBlock>

        <MatchTeam>
          <MatchCrestRing>
            <MediaFrame
              variant="crest"
              image={featured.awayTeamImage}
              fallbackLabel={getTeamInitials(featured.awayTeamName)}
              fit="container"
            />
          </MatchCrestRing>
          <MatchTeamName isGoldgetters={awayIsGoldgetters}>
            {featured.awayTeamName ?? ''}
          </MatchTeamName>
        </MatchTeam>
      </MatchVersus>

      <MatchFooter>
        <span>{featured.venueName ?? ''}</span>
        <GoldgettersButton asChild>
          <Link href={`/wedstrijden/${featured.id}`}>
            {isPlayed ? copy.matchReportCta : copy.matchDetailsCta}
            <ArrowRight data-icon="inline-end" aria-hidden="true" />
          </Link>
        </GoldgettersButton>
      </MatchFooter>
    </>
  );
}

export function HomeMatchCenterSection({
  matchState,
  topScorers,
}: Pick<HomePageData, 'matchState' | 'topScorers'>) {
  const copy = nl.frontend.home.matchCenter;
  const featured = matchState.featuredMatch;
  const sidebarUpcoming = featured
    ? matchState.upcomingMatches.filter((match) => match.id !== featured.id)
    : matchState.upcomingMatches;

  return (
    <SectionBand headingId="home-match-center-heading">
      <SectionHeader
        headingId="home-match-center-heading"
        label={copy.label}
        title={copy.title}
        action={
          <SectionLink href="/wedstrijden">{copy.calendarCta}</SectionLink>
        }
      />

      <MatchCenterGrid>
        <MatchSpotlightCard>
          {featured ? (
            <MatchSpotlightContent featured={featured} />
          ) : (
            <div>
              <DisplayTitle asChild size="panel">
                <h3>{copy.emptyTitle}</h3>
              </DisplayTitle>
              <BodyText size="compact" tone="muted">
                {copy.emptyBody}
              </BodyText>
            </div>
          )}
        </MatchSpotlightCard>

        <MatchSideStack>
          <MatchSidePanel>
            {matchState.recentForm.length > 0 ? (
              <GoldgettersToolbar>
                <DisplayTitle asChild size="detail">
                  <h3>{copy.recentFormLabel}</h3>
                </DisplayTitle>
                <GoldgettersToolbarGroup>
                  {matchState.recentForm.map((item) => (
                    <MatchResultBadge key={item.id} outcome={item.outcome} />
                  ))}
                </GoldgettersToolbarGroup>
              </GoldgettersToolbar>
            ) : null}

            <UpcomingSection>
              <GoldgettersToolbar>
                <SectionLabel>{copy.upcomingTitle}</SectionLabel>
                <SectionLink href="/wedstrijden">
                  {copy.calendarShortCta}
                </SectionLink>
              </GoldgettersToolbar>
              {sidebarUpcoming.length > 0 ? (
                <UpcomingList>
                  {sidebarUpcoming.map((match) => (
                    <UpcomingItem
                      key={match.id}
                      href={`/wedstrijden/${match.id}`}
                      dateLabel={formatShortFixtureDate(match.date)}
                      title={getFixtureTitle(match)}
                      meta={formatFixtureMeta(match)}
                      badge={
                        isGoldgettersTeam(match.homeTeamName)
                          ? copy.homeBadge
                          : copy.awayBadge
                      }
                    />
                  ))}
                </UpcomingList>
              ) : (
                <BodyText size="compact" tone="muted">
                  {copy.upcomingEmpty}
                </BodyText>
              )}
            </UpcomingSection>
          </MatchSidePanel>

          <MatchSidePanel>
            <GoldgettersToolbar>
              <SectionLabel>{copy.scorersTitle}</SectionLabel>
              <SectionLink href="/statistieken">
                {copy.scorersShortCta}
              </SectionLink>
            </GoldgettersToolbar>
            {topScorers.length > 0 ? (
              <ScorersList>
                {topScorers.map((player) => (
                  <ScorerItem
                    key={player.playerId}
                    initials={getInitials(player.playerName)}
                    name={player.playerName}
                    summary={formatScorerSummary(player.goals, player.assists)}
                  />
                ))}
              </ScorersList>
            ) : (
              <BodyText size="compact" tone="muted">
                {copy.scorersEmpty}
              </BodyText>
            )}
          </MatchSidePanel>
        </MatchSideStack>
      </MatchCenterGrid>
    </SectionBand>
  );
}
