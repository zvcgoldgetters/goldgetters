import { LandingRosterCarousel } from '@/components/goldgetters/design/landing-roster-carousel';
import { nl } from '@/lib/i18n/nl';
import { formatDate } from '@/lib/date-formatting';
import { getInitials } from '@/lib/text-formatting';
import {
  GoldgettersBadge,
  MatchResultBadge,
} from '@/components/goldgetters/design/badge';
import {
  GoldgettersCard,
  GoldgettersCardBody,
} from '@/components/goldgetters/design/card';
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
  LandingMatchMeta,
  LandingMatchRow,
  LandingMatchScoreBlock,
  LandingMatchScoreValue,
  LandingMatchTeam,
  LandingMatchTeamName,
  LandingMatchVersus,
  LandingScorerItem,
  LandingScorersGrid,
  LandingScorersHeader,
  LandingScorersPanel,
  LandingSectionHeader,
  LandingSectionLink,
  LandingSplitColumn,
  LandingSplitGrid,
} from '@/components/goldgetters/design/landing';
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

function MatchCenterSection({
  matchState,
  topScorers,
}: Pick<HomePageData, 'matchState' | 'topScorers'>) {
  const copy = nl.frontend.home.matchCenter;
  const featured = matchState.featuredMatch;
  const matchDateLabel = featured
    ? formatDate(featured.date, {
        weekday: 'short',
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      })
    : null;
  const matchTimeLabel = featured
    ? formatDate(featured.date, { hour: '2-digit', minute: '2-digit' })
    : null;

  return (
    <LandingBand headingId="home-match-center-heading">
      <LandingSectionHeader
        headingId="home-match-center-heading"
        label={copy.label}
        title={matchState.isOffseason ? copy.offseasonTitle : copy.title}
        action={
          <LandingSectionLink href="/wedstrijden">
            {copy.calendarCta}
          </LandingSectionLink>
        }
      />

      <GoldgettersCard variant="warm">
        <GoldgettersCardBody>
          {featured ? (
            <LandingMatchRow>
              <LandingMatchVersus>
                <LandingMatchTeam align="left">
                  <MediaFrame
                    variant="crest"
                    image={featured.homeTeamImage}
                    fallbackLabel={getTeamInitials(featured.homeTeamName)}
                  />
                  <LandingMatchTeamName
                    isGoldgetters={isGoldgettersTeam(featured.homeTeamName)}
                  >
                    {featured.homeTeamName ?? featured.title}
                  </LandingMatchTeamName>
                </LandingMatchTeam>

                <LandingMatchScoreBlock>
                  {featured.homeScore !== null &&
                  featured.awayScore !== null ? (
                    <LandingMatchScoreValue>
                      {featured.homeScore}–{featured.awayScore}
                    </LandingMatchScoreValue>
                  ) : (
                    <MonoText>vs</MonoText>
                  )}
                  {matchTimeLabel ? (
                    <MonoText>{matchTimeLabel}</MonoText>
                  ) : null}
                </LandingMatchScoreBlock>

                <LandingMatchTeam align="right">
                  <MediaFrame
                    variant="crest"
                    image={featured.awayTeamImage}
                    fallbackLabel={getTeamInitials(featured.awayTeamName)}
                  />
                  <LandingMatchTeamName
                    isGoldgetters={isGoldgettersTeam(featured.awayTeamName)}
                  >
                    {featured.awayTeamName ?? ''}
                  </LandingMatchTeamName>
                </LandingMatchTeam>
              </LandingMatchVersus>

              <LandingMatchMeta>
                {matchDateLabel ? <MonoText>{matchDateLabel}</MonoText> : null}
                {featured.venueName ? <span>{featured.venueName}</span> : null}
                {featured.leagueName ? (
                  <GoldgettersBadge tone="subtle">
                    {featured.leagueName}
                  </GoldgettersBadge>
                ) : null}
              </LandingMatchMeta>
            </LandingMatchRow>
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

          {matchState.recentForm.length > 0 ? (
            <LandingFormRow>
              <MonoText>{copy.recentFormLabel}</MonoText>
              <LandingFormBadges>
                {matchState.recentForm.map((item) => (
                  <MatchResultBadge key={item.id} outcome={item.outcome} />
                ))}
              </LandingFormBadges>
            </LandingFormRow>
          ) : null}

          <LandingScorersPanel>
            <LandingScorersHeader>
              <DisplayTitle asChild size="detail">
                <h3>{copy.scorersTitle}</h3>
              </DisplayTitle>
              <LandingSectionLink href="/statistieken">
                {copy.scorersCta}
              </LandingSectionLink>
            </LandingScorersHeader>
            {topScorers.length > 0 ? (
              <LandingScorersGrid>
                {topScorers.map((player) => (
                  <LandingScorerItem
                    key={player.playerId}
                    initials={getInitials(player.playerName)}
                    name={player.playerName}
                    summary={formatScorerSummary(player.goals, player.assists)}
                  />
                ))}
              </LandingScorersGrid>
            ) : (
              <BodyText size="compact" tone="muted">
                {copy.scorersEmpty}
              </BodyText>
            )}
          </LandingScorersPanel>
        </GoldgettersCardBody>
      </GoldgettersCard>
    </LandingBand>
  );
}

export function HomePageSections({ data }: { data: HomePageData }) {
  const copy = nl.frontend.home;
  const { matchState, topScorers, hero, corePlayers, albums } = data;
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
                {hero?.leagueName ? (
                  <LandingClubStat
                    value={hero.leagueName}
                    label={copy.club.leagueLabel}
                  />
                ) : null}
              </LandingClubStats>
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

      <LandingBand headingId="home-albums-heading" tone="subtle">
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

      <LandingBand headingId="home-visit-heading">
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
