import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { nl } from '@/lib/i18n/nl';
import { formatDate } from '@/lib/date-formatting';
import { getInitials } from '@/lib/text-formatting';
import {
  GoldgettersBadge,
  MatchResultBadge,
} from '@/components/goldgetters/design/badge';
import { GoldgettersButton } from '@/components/goldgetters/design/button';
import { GoldgettersCard } from '@/components/goldgetters/design/card';
import {
  LandingAccentBar,
  LandingActionCard,
  LandingActionStack,
  LandingAlbumCardLink,
  LandingAlbumGrid,
  LandingAlbumMetaRow,
  LandingBand,
  LandingCardBody,
  LandingClubCopy,
  LandingClubStat,
  LandingClubStats,
  LandingFormBadges,
  LandingFormRow,
  LandingMatchCrestRing,
  LandingMatchFooter,
  LandingMatchGrid,
  LandingMatchScoreBlock,
  LandingMatchScoreValue,
  LandingMatchSidePanel,
  LandingMatchSideStack,
  LandingMatchSpotlightCard,
  LandingMatchTeam,
  LandingMatchTeamName,
  LandingMatchTopMeta,
  LandingMatchVersus,
  LandingNewsCardLink,
  LandingNewsExcerpt,
  LandingNewsGrid,
  LandingPanelHeader,
  LandingScorerItem,
  LandingScorersList,
  LandingSectionHeader,
  LandingSectionLink,
  LandingSplitColumn,
  LandingSplitGrid,
  LandingUpcomingItem,
  LandingUpcomingList,
  LandingUpcomingSection,
} from '@/components/goldgetters/design/landing';
import { LandingRosterCarousel } from '@/components/goldgetters/design/landing-roster-carousel';
import { MediaFrame } from '@/components/goldgetters/design/media-frame';
import {
  RosterCardHeaderRow,
  RosterCardIdentity,
  RosterCardPlayerName,
  RosterCardTitleRow,
  RosterPortraitFrame,
} from '@/components/goldgetters/design/roster-card';
import { ShirtNumberBadge } from '@/components/goldgetters/design/shirt-number-badge';
import {
  BodyText,
  DisplayTitle,
  MonoText,
  SectionLabel,
} from '@/components/goldgetters/design/typography';
import {
  getTeamInitials,
  isGoldgettersTeam,
} from '@/features/matches/matches-list-utils';
import type { PublicMatchSummary } from '@/features/matches/data';
import type { PublicTeamPlayer } from '@/features/team/data';
import type { HomePageData } from './home-selectors';

function getPositionLabel(
  position: PublicTeamPlayer['position'],
): string | null {
  switch (position) {
    case 'goalkeeper':
      return 'Doelman';
    case 'outfield':
      return 'Veldspeler';
    default:
      return null;
  }
}

function getClubRoleLabel(
  clubRole: PublicTeamPlayer['clubRole'],
): string | null {
  switch (clubRole) {
    case 'captain':
      return 'Kapitein';
    case 'chairman':
      return 'Voorzitter';
    case 'secretary':
      return 'Secretaris';
    case 'webmaster':
      return 'Webmaster';
    default:
      return null;
  }
}

function getPlayerBadgeLabel(player: PublicTeamPlayer): string | null {
  return getClubRoleLabel(player.clubRole) ?? getPositionLabel(player.position);
}

function formatScorerSummary(goals: number, assists: number): string {
  const copy = nl.frontend.home.matchCenter;
  if (assists > 0) {
    const assistLabel = assists === 1 ? copy.assistSingular : copy.assistsShort;
    return `${goals} ${copy.goalsShort} · ${assists} ${assistLabel}`;
  }
  return `${goals} ${copy.goalsShort}`;
}

function formatPhotoCount(count: number): string {
  const copy = nl.frontend.home.albums;
  return `${count} ${count === 1 ? copy.photoSingular : copy.photoPlural}`;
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
      <LandingMatchTopMeta>
        <GoldgettersBadge tone="gold">
          {isPlayed ? copy.latestResultBadge : copy.nextMatchBadge}
        </GoldgettersBadge>
        {featured.leagueName ? (
          <GoldgettersBadge tone="subtle">
            {featured.leagueName}
          </GoldgettersBadge>
        ) : null}
      </LandingMatchTopMeta>

      <LandingMatchVersus>
        <LandingMatchTeam>
          <LandingMatchCrestRing>
            <MediaFrame
              variant="crest"
              image={featured.homeTeamImage}
              fallbackLabel={getTeamInitials(featured.homeTeamName)}
              className="size-full"
            />
          </LandingMatchCrestRing>
          <LandingMatchTeamName isGoldgetters={homeIsGoldgetters}>
            {featured.homeTeamName ?? featured.title}
          </LandingMatchTeamName>
        </LandingMatchTeam>

        <LandingMatchScoreBlock>
          {isPlayed &&
          featured.homeScore !== null &&
          featured.awayScore !== null ? (
            <LandingMatchScoreValue
              homeScore={featured.homeScore}
              awayScore={featured.awayScore}
            />
          ) : (
            <DisplayTitle asChild size="panel">
              <span>vs</span>
            </DisplayTitle>
          )}
          {kickoffSummary ? <MonoText>{kickoffSummary}</MonoText> : null}
        </LandingMatchScoreBlock>

        <LandingMatchTeam>
          <LandingMatchCrestRing>
            <MediaFrame
              variant="crest"
              image={featured.awayTeamImage}
              fallbackLabel={getTeamInitials(featured.awayTeamName)}
              className="size-full"
            />
          </LandingMatchCrestRing>
          <LandingMatchTeamName isGoldgetters={awayIsGoldgetters}>
            {featured.awayTeamName ?? ''}
          </LandingMatchTeamName>
        </LandingMatchTeam>
      </LandingMatchVersus>

      <LandingMatchFooter>
        <span>{featured.venueName ?? ''}</span>
        <GoldgettersButton asChild tone="gold">
          <Link href={`/wedstrijden/${featured.id}`}>
            {isPlayed ? copy.matchReportCta : copy.matchDetailsCta}
            <ArrowRight data-icon="inline-end" aria-hidden="true" />
          </Link>
        </GoldgettersButton>
      </LandingMatchFooter>
    </>
  );
}

function MatchCenterSection({
  matchState,
  topScorers,
}: Pick<HomePageData, 'matchState' | 'topScorers'>) {
  const copy = nl.frontend.home.matchCenter;
  const featured = matchState.featuredMatch;
  const sidebarUpcoming = featured
    ? matchState.upcomingMatches.filter((match) => match.id !== featured.id)
    : matchState.upcomingMatches;

  return (
    <LandingBand headingId="home-match-center-heading">
      <LandingSectionHeader
        headingId="home-match-center-heading"
        label={copy.label}
        title={copy.title}
        action={
          <LandingSectionLink href="/wedstrijden">
            {copy.calendarCta}
          </LandingSectionLink>
        }
      />

      <LandingMatchGrid>
        <LandingMatchSpotlightCard>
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
        </LandingMatchSpotlightCard>

        <LandingMatchSideStack>
          <LandingMatchSidePanel>
            {matchState.recentForm.length > 0 ? (
              <LandingFormRow>
                <DisplayTitle asChild size="detail">
                  <h3>{copy.recentFormLabel}</h3>
                </DisplayTitle>
                <LandingFormBadges>
                  {matchState.recentForm.map((item) => (
                    <MatchResultBadge key={item.id} outcome={item.outcome} />
                  ))}
                </LandingFormBadges>
              </LandingFormRow>
            ) : null}

            <LandingUpcomingSection>
              <LandingPanelHeader>
                <SectionLabel>{copy.upcomingTitle}</SectionLabel>
                <LandingSectionLink href="/wedstrijden">
                  {copy.calendarShortCta}
                </LandingSectionLink>
              </LandingPanelHeader>
              {sidebarUpcoming.length > 0 ? (
                <LandingUpcomingList>
                  {sidebarUpcoming.map((match) => (
                    <LandingUpcomingItem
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
                </LandingUpcomingList>
              ) : (
                <BodyText size="compact" tone="muted">
                  {copy.upcomingEmpty}
                </BodyText>
              )}
            </LandingUpcomingSection>
          </LandingMatchSidePanel>

          <LandingMatchSidePanel>
            <LandingPanelHeader>
              <SectionLabel>{copy.scorersTitle}</SectionLabel>
              <LandingSectionLink href="/statistieken">
                {copy.scorersShortCta}
              </LandingSectionLink>
            </LandingPanelHeader>
            {topScorers.length > 0 ? (
              <LandingScorersList>
                {topScorers.map((player) => (
                  <LandingScorerItem
                    key={player.playerId}
                    initials={getInitials(player.playerName)}
                    name={player.playerName}
                    summary={formatScorerSummary(player.goals, player.assists)}
                  />
                ))}
              </LandingScorersList>
            ) : (
              <BodyText size="compact" tone="muted">
                {copy.scorersEmpty}
              </BodyText>
            )}
          </LandingMatchSidePanel>
        </LandingMatchSideStack>
      </LandingMatchGrid>
    </LandingBand>
  );
}

export function HomePageSections({ data }: { data: HomePageData }) {
  const copy = nl.frontend.home;
  const {
    matchState,
    topScorers,
    clubTotals,
    hero,
    corePlayers,
    news,
    albums,
  } = data;
  const showCoreCount = hero !== null || corePlayers.length > 0;
  const coreCount = hero ? hero.coreCount : corePlayers.length;
  const visitImage = hero?.image ?? albums[0]?.coverImage ?? null;

  return (
    <>
      <MatchCenterSection matchState={matchState} topScorers={topScorers} />

      <LandingBand headingId="home-club-heading" tone="subtle">
        <LandingSplitGrid>
          <LandingSplitColumn>
            <LandingClubCopy>
              <LandingAccentBar />
              <SectionLabel>{copy.club.label}</SectionLabel>
              <DisplayTitle asChild size="intro">
                <h2 id="home-club-heading">{copy.club.title}</h2>
              </DisplayTitle>
              <BodyText size="base" measure="prose">
                {copy.club.body}
              </BodyText>
              <LandingClubStats>
                <LandingClubStat
                  value={copy.club.foundedValue}
                  label={copy.club.foundedLabel}
                />
                {showCoreCount ? (
                  <LandingClubStat
                    value={String(coreCount)}
                    label={copy.club.corePlayersLabel}
                  />
                ) : null}
                {clubTotals ? (
                  <>
                    <LandingClubStat
                      value={String(clubTotals.matchCount)}
                      label={copy.club.matchesPlayedLabel}
                    />
                    <LandingClubStat
                      value={String(clubTotals.totalGoalsFor)}
                      label={copy.club.goalsLabel}
                    />
                  </>
                ) : null}
              </LandingClubStats>
              {clubTotals ? (
                <BodyText size="compact" tone="muted">
                  {copy.club.statsScopeNote}
                </BodyText>
              ) : null}
            </LandingClubCopy>
          </LandingSplitColumn>

          <LandingSplitColumn>
            <MediaFrame
              variant="venueHero"
              rounded="xl"
              image={hero?.image ?? null}
              fallbackLabel="ZG"
              sizes="(max-width: 1024px) 100vw, 50vw"
            />
          </LandingSplitColumn>
        </LandingSplitGrid>
      </LandingBand>

      <LandingBand headingId="home-roster-heading">
        <LandingSectionHeader
          headingId="home-roster-heading"
          label={copy.roster.label}
          title={copy.roster.title}
          subtitle={copy.roster.subtitle}
          action={
            <LandingSectionLink href="/team">
              {copy.roster.cta}
            </LandingSectionLink>
          }
        />

        {corePlayers.length > 0 ? (
          <LandingRosterCarousel headingId="home-roster-heading">
            {corePlayers.map((player) => {
              const badgeLabel = getPlayerBadgeLabel(player);

              return (
                <GoldgettersCard key={player.id} variant="flush">
                  <RosterPortraitFrame
                    fallbackLabel={player.initials}
                    image={player.photo}
                    sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 25vw"
                  />
                  <LandingCardBody>
                    <RosterCardHeaderRow>
                      <RosterCardIdentity>
                        <RosterCardTitleRow>
                          <DisplayTitle asChild size="detail">
                            <RosterCardPlayerName>
                              {player.name}
                            </RosterCardPlayerName>
                          </DisplayTitle>
                        </RosterCardTitleRow>
                        {badgeLabel ? (
                          <GoldgettersBadge tone="subtle">
                            {badgeLabel}
                          </GoldgettersBadge>
                        ) : null}
                      </RosterCardIdentity>
                      {player.shirtNumber !== null ? (
                        <ShirtNumberBadge number={player.shirtNumber} />
                      ) : null}
                    </RosterCardHeaderRow>
                  </LandingCardBody>
                </GoldgettersCard>
              );
            })}
          </LandingRosterCarousel>
        ) : (
          <BodyText size="base" tone="muted">
            {copy.roster.emptyBody}
          </BodyText>
        )}
      </LandingBand>

      <LandingBand headingId="home-news-heading" tone="subtle">
        <LandingSectionHeader
          headingId="home-news-heading"
          label={copy.news.label}
          title={copy.news.title}
          action={
            <LandingSectionLink href="/nieuws">
              {copy.news.cta}
            </LandingSectionLink>
          }
        />

        {news.length > 0 ? (
          <LandingNewsGrid single={news.length === 1}>
            {news.map((article) => {
              const publishedLabel = article.publishedAt
                ? formatDate(article.publishedAt, {
                    day: 'numeric',
                    month: 'short',
                    year: 'numeric',
                  })
                : null;

              return (
                <LandingNewsCardLink
                  key={article.id}
                  href={`/nieuws/${article.slug}`}
                >
                  <GoldgettersCard variant="flush" interactive>
                    <MediaFrame
                      variant="video"
                      image={article.image}
                      fallbackLabel="ZG"
                      sizes={
                        news.length === 1
                          ? '(max-width: 768px) 100vw, 576px'
                          : '(max-width: 768px) 100vw, 33vw'
                      }
                    />
                    <LandingCardBody>
                      {publishedLabel ? (
                        <MonoText>{publishedLabel}</MonoText>
                      ) : null}
                      <DisplayTitle asChild size="detail">
                        <h3>{article.title}</h3>
                      </DisplayTitle>
                      {article.excerpt ? (
                        <LandingNewsExcerpt>
                          {article.excerpt}
                        </LandingNewsExcerpt>
                      ) : null}
                    </LandingCardBody>
                  </GoldgettersCard>
                </LandingNewsCardLink>
              );
            })}
          </LandingNewsGrid>
        ) : (
          <BodyText size="base" tone="muted">
            {copy.news.emptyBody}
          </BodyText>
        )}
      </LandingBand>

      <LandingBand headingId="home-albums-heading">
        <LandingSectionHeader
          headingId="home-albums-heading"
          label={copy.albums.label}
          title={copy.albums.title}
          action={
            <LandingSectionLink href="/fotos">
              {copy.albums.cta}
            </LandingSectionLink>
          }
        />

        {albums.length > 0 ? (
          <LandingAlbumGrid single={albums.length === 1}>
            {albums.map((album) => {
              const albumDate = formatDate(album.eventDate, {
                day: 'numeric',
                month: 'short',
                year: 'numeric',
              });

              return (
                <LandingAlbumCardLink
                  key={album.id}
                  href={`/fotos/${album.slug}`}
                >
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
                    <LandingCardBody>
                      <DisplayTitle asChild size="detail">
                        <h3>{album.title}</h3>
                      </DisplayTitle>
                      <LandingAlbumMetaRow>
                        {albumDate ? <MonoText>{albumDate}</MonoText> : null}
                        <MonoText>
                          {formatPhotoCount(album.photoCount)}
                        </MonoText>
                      </LandingAlbumMetaRow>
                    </LandingCardBody>
                  </GoldgettersCard>
                </LandingAlbumCardLink>
              );
            })}
          </LandingAlbumGrid>
        ) : (
          <BodyText size="base" tone="muted">
            {copy.albums.emptyBody}
          </BodyText>
        )}
      </LandingBand>

      <LandingBand headingId="home-visit-heading" tone="subtle">
        <LandingSplitGrid>
          <LandingSplitColumn>
            <MediaFrame
              variant="venueHero"
              rounded="xl"
              image={visitImage}
              fallbackLabel="ZG"
              sizes="(max-width: 1024px) 100vw, 50vw"
            />
          </LandingSplitColumn>

          <LandingSplitColumn>
            <LandingClubCopy>
              <LandingAccentBar />
              <SectionLabel>{copy.visit.label}</SectionLabel>
              <DisplayTitle asChild size="intro">
                <h2 id="home-visit-heading">{copy.visit.title}</h2>
              </DisplayTitle>
              <BodyText size="base" measure="prose">
                {copy.visit.body}
              </BodyText>
            </LandingClubCopy>
            <LandingActionStack>
              <LandingActionCard
                href="/wedstrijden"
                title={copy.visit.supportTitle}
                body={copy.visit.supportBody}
              />
              <LandingActionCard
                href="/contact"
                title={copy.visit.contactTitle}
                body={copy.visit.contactBody}
              />
            </LandingActionStack>
          </LandingSplitColumn>
        </LandingSplitGrid>
      </LandingBand>
    </>
  );
}
