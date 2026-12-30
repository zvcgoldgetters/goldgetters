import { GoldgettersBadge } from '@/components/goldgetters/design/badge';
import {
  GoldgettersCard,
  GoldgettersCardContent,
} from '@/components/goldgetters/design/card';
import { MediaFrame } from '@/components/goldgetters/design/media-frame';
import {
  RosterCardHeaderRow,
  RosterCardIdentity,
  RosterCardMetaRow,
  RosterCardPlayerLink,
  RosterCardPlayerName,
  RosterCardTenure,
  RosterCardTitleRow,
  RosterPortraitFrame,
  TeamHeroAsideSlot,
  TeamHeroMediaBand,
  TeamHeroMediaItem,
  TenureProgressBar,
} from '@/components/goldgetters/design/roster-card';
import { ShirtNumberBadge } from '@/components/goldgetters/design/shirt-number-badge';
import {
  BodyText,
  DisplayTitle,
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
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import { formatElapsedDuration } from '@/lib/date-formatting';
import type {
  PublicClubRole,
  PublicPlayerPosition,
  PublicTeamPlayer,
  TeamHeroData,
  TeamRosterData,
} from './data';
import { ReserveTable } from './reserve-table';

const POSITION_LABELS: Record<PublicPlayerPosition, string> = {
  goalkeeper: 'Doelman',
  outfield: 'Veldspeler',
};

const ROLE_LABELS: Record<PublicClubRole, string> = {
  captain: 'Kapitein',
  chairman: 'Voorzitter',
  secretary: 'Secretaris',
  webmaster: 'Webmaster',
  player: 'Speler',
};

function getCoreBadgeLabel(player: PublicTeamPlayer): string | null {
  if (player.clubRole && player.clubRole !== 'player') {
    return ROLE_LABELS[player.clubRole];
  }
  return null;
}

function getTenureYears(
  player: PublicTeamPlayer,
  currentYear: number,
): number | null {
  return player.joinedYear === null
    ? null
    : Math.max(0, currentYear - player.joinedYear);
}

function getAsideTitle(hasLogo: boolean, hasKitImage: boolean): string {
  if (hasLogo && hasKitImage) {
    return 'Uitrusting & Logo';
  }
  return hasLogo ? 'Logo' : 'Uitrusting';
}

function SquadSummary({ hero }: { hero: TeamHeroData }) {
  return (
    <GoldgettersToolbarGroup>
      <BodyText size="detail" tone="muted">
        {hero.coreCount} kernspelers · {hero.reserveCount} aansluitende kern
      </BodyText>
      {hero.leagueName ? (
        <Badge variant="outline">{hero.leagueName}</Badge>
      ) : null}
    </GoldgettersToolbarGroup>
  );
}

function HeroAsideCard({
  hasKitImage,
  hasLogo,
  hero,
}: {
  hasKitImage: boolean;
  hasLogo: boolean;
  hero: TeamHeroData;
}) {
  const isSingle = hasLogo !== hasKitImage;

  return (
    <GoldgettersCard variant="flush">
      <TeamHeroMediaBand single={isSingle}>
        {hasLogo ? (
          <TeamHeroMediaItem>
            <MediaFrame
              image={hero.logo}
              sizes="(max-width: 1024px) 160px, 176px"
              variant="square"
            />
            {!isSingle ? (
              <BodyText size="detail" tone="muted">
                Logo
              </BodyText>
            ) : null}
          </TeamHeroMediaItem>
        ) : null}
        {hasKitImage ? (
          <TeamHeroMediaItem>
            <MediaFrame
              image={hero.kitImage}
              sizes="(max-width: 1024px) 160px, 176px"
              variant="square"
            />
            {!isSingle ? (
              <BodyText size="detail" tone="muted">
                Uitrusting
              </BodyText>
            ) : null}
          </TeamHeroMediaItem>
        ) : null}
      </TeamHeroMediaBand>
      <GoldgettersCardContent>
        <DisplayTitle asChild size="detail">
          <h2>{getAsideTitle(hasLogo, hasKitImage)}</h2>
        </DisplayTitle>
      </GoldgettersCardContent>
    </GoldgettersCard>
  );
}

function HeroBand({ hero }: { hero: TeamHeroData }) {
  const hasImage = hero.image !== null;
  const hasLogo = hero.logo !== null;
  const hasKitImage = hero.kitImage !== null;
  const hasAsideMedia = hasLogo || hasKitImage;
  const isSingleAside = hasLogo !== hasKitImage;

  const imageCard = hasImage ? (
    <GoldgettersCard variant="flush">
      <MediaFrame
        image={hero.image}
        preload
        sizes={hasAsideMedia ? '(max-width: 1024px) 100vw, 65vw' : '100vw'}
        variant="teamHero"
      />
      <GoldgettersCardContent>
        <GoldgettersToolbar>
          <BodyText size="detail" tone="muted">
            {hero.coreCount} kernspelers · {hero.reserveCount} aansluitende kern
          </BodyText>
          {hero.leagueName ? (
            <Badge variant="outline">{hero.leagueName}</Badge>
          ) : null}
        </GoldgettersToolbar>
      </GoldgettersCardContent>
    </GoldgettersCard>
  ) : null;

  const asideCard = hasAsideMedia ? (
    <TeamHeroAsideSlot constrained={!hasImage} single={isSingleAside}>
      <HeroAsideCard hasKitImage={hasKitImage} hasLogo={hasLogo} hero={hero} />
    </TeamHeroAsideSlot>
  ) : null;

  if (imageCard && asideCard) {
    return (
      <GoldgettersGrid columns="contentAside" gap="md">
        {imageCard}
        {asideCard}
      </GoldgettersGrid>
    );
  }

  if (imageCard) {
    return imageCard;
  }

  return (
    <GoldgettersStack gap="md">
      <SquadSummary hero={hero} />
      {asideCard}
    </GoldgettersStack>
  );
}

function CorePlayerCard({
  player,
  longestTenure,
  currentYear,
}: {
  player: PublicTeamPlayer;
  longestTenure: number;
  currentYear: number;
}) {
  const badgeLabel = getCoreBadgeLabel(player);
  const tenure = getTenureYears(player, currentYear);
  const tenureLabel = formatElapsedDuration(player, currentYear);

  return (
    <GoldgettersCard variant="flush" interactive>
      <RosterPortraitFrame
        fallbackLabel={player.initials}
        image={player.photo}
        sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 25vw"
        variant="portrait"
      />
      <GoldgettersCardContent>
        <GoldgettersStack gap="sm">
          <RosterCardHeaderRow>
            <RosterCardIdentity>
              <RosterCardTitleRow>
                <DisplayTitle asChild size="detail">
                  <RosterCardPlayerName>
                    <RosterCardPlayerLink href={`/team/${player.id}`} stretched>
                      {player.name}
                    </RosterCardPlayerLink>
                  </RosterCardPlayerName>
                </DisplayTitle>
                {badgeLabel ? (
                  <GoldgettersBadge tone="gold">{badgeLabel}</GoldgettersBadge>
                ) : null}
              </RosterCardTitleRow>
            </RosterCardIdentity>
            {player.shirtNumber !== null ? (
              <ShirtNumberBadge number={player.shirtNumber} />
            ) : null}
          </RosterCardHeaderRow>
          <GoldgettersStack gap="sm">
            {player.position ||
            (player.joinedYear !== null &&
              tenure !== null &&
              tenureLabel !== null) ? (
              <RosterCardMetaRow>
                {player.position ? (
                  <BodyText size="detail" tone="muted">
                    {POSITION_LABELS[player.position]}
                  </BodyText>
                ) : (
                  <span aria-hidden="true" />
                )}
                {player.joinedYear !== null &&
                tenure !== null &&
                tenureLabel !== null ? (
                  <BodyText size="detail" tone="muted">
                    <RosterCardTenure>{tenureLabel} lid</RosterCardTenure>
                  </BodyText>
                ) : null}
              </RosterCardMetaRow>
            ) : null}
            {player.joinedYear !== null &&
            tenure !== null &&
            tenureLabel !== null ? (
              <TenureProgressBar
                label={`${player.name}: ${tenureLabel} lid sinds ${player.joinedYear}`}
                max={Math.max(longestTenure, 1)}
                value={tenure}
              />
            ) : null}
          </GoldgettersStack>
        </GoldgettersStack>
      </GoldgettersCardContent>
    </GoldgettersCard>
  );
}

export function TeamIntro({ leagueName }: { leagueName?: string | null }) {
  return (
    <GoldgettersStack gap="md">
      <GoldgettersToolbarGroup>
        <GoldgettersBadge tone="gold">ZVC Goldgetters</GoldgettersBadge>
        {leagueName ? (
          <BodyText size="detail" tone="muted">
            {leagueName}
          </BodyText>
        ) : null}
      </GoldgettersToolbarGroup>
      <DisplayTitle asChild size="intro">
        <h1>Team</h1>
      </DisplayTitle>
      <BodyText tone="muted">
        Maak kennis met de spelerskern en aanvullende selectie van ZVC
        Goldgetters.
      </BodyText>
    </GoldgettersStack>
  );
}

function renderHero(hero: TeamHeroData | null | undefined) {
  if (!hero) {
    return null;
  }
  if (hero.image || hero.logo || hero.kitImage) {
    return <HeroBand hero={hero} />;
  }
  return <SquadSummary hero={hero} />;
}

export function TeamRosterContent({ roster }: { roster: TeamRosterData }) {
  const isEmpty =
    roster.corePlayers.length === 0 && roster.reservePlayers.length === 0;
  const currentYear = new Date().getUTCFullYear();
  const everyone = [...roster.corePlayers, ...roster.reservePlayers];
  const longestTenure = everyone.reduce((longest, player) => {
    const tenure = getTenureYears(player, currentYear);
    return tenure === null ? longest : Math.max(longest, tenure);
  }, 0);

  return (
    <>
      {isEmpty ? (
        <BodyText size="base" tone="muted">
          Er zijn momenteel geen spelers beschikbaar.
        </BodyText>
      ) : (
        <GoldgettersStack gap="lg">
          {renderHero(roster.hero)}

          <section aria-labelledby="team-core-heading">
            <GoldgettersStack gap="md">
              <GoldgettersToolbarGroup>
                <DisplayTitle asChild size="panel">
                  <h2 id="team-core-heading">Spelerskern</h2>
                </DisplayTitle>
                <Badge variant="outline">{roster.corePlayers.length}</Badge>
              </GoldgettersToolbarGroup>

              {roster.corePlayers.length === 0 ? (
                <BodyText size="base" tone="muted">
                  Geen kernspelers gevonden.
                </BodyText>
              ) : (
                <GoldgettersGrid columns="four" gap="md">
                  {roster.corePlayers.map((player) => (
                    <CorePlayerCard
                      key={String(player.id)}
                      currentYear={currentYear}
                      longestTenure={longestTenure}
                      player={player}
                    />
                  ))}
                </GoldgettersGrid>
              )}
            </GoldgettersStack>
          </section>

          <Separator />

          <ReserveTable
            currentYear={currentYear}
            longestTenure={longestTenure}
            players={roster.reservePlayers}
          />
        </GoldgettersStack>
      )}
    </>
  );
}

export function TeamRoster({ roster }: { roster: TeamRosterData }) {
  return (
    <GoldgettersStage variant="spotlight">
      <GoldgettersContainer spacing="sm" width="editorial">
        <GoldgettersStack gap="lg">
          <TeamIntro leagueName={roster.hero?.leagueName} />
          <TeamRosterContent roster={roster} />
        </GoldgettersStack>
      </GoldgettersContainer>
    </GoldgettersStage>
  );
}
