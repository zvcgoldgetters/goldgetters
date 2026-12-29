import { nl } from '@/lib/i18n/nl';
import { GoldgettersBadge } from '@/components/goldgetters/design/badge';
import { GoldgettersCard } from '@/components/goldgetters/design/card';
import { CardCarousel } from '@/components/goldgetters/design/card-carousel';
import { ContentCardBody } from '@/components/goldgetters/design/content-grid';
import {
  RosterCardHeaderRow,
  RosterCardIdentity,
  RosterCardPlayerName,
  RosterCardTitleRow,
  RosterPortraitFrame,
} from '@/components/goldgetters/design/roster-card';
import {
  SectionBand,
  SectionHeader,
  SectionLink,
} from '@/components/goldgetters/design/section';
import { ShirtNumberBadge } from '@/components/goldgetters/design/shirt-number-badge';
import {
  BodyText,
  DisplayTitle,
} from '@/components/goldgetters/design/typography';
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

export function HomeRosterSection({
  corePlayers,
}: Pick<HomePageData, 'corePlayers'>) {
  const copy = nl.frontend.home.roster;

  return (
    <SectionBand headingId="home-roster-heading">
      <SectionHeader
        headingId="home-roster-heading"
        label={copy.label}
        title={copy.title}
        subtitle={copy.subtitle}
        action={<SectionLink href="/team">{copy.cta}</SectionLink>}
      />

      {corePlayers.length > 0 ? (
        <CardCarousel headingId="home-roster-heading">
          {corePlayers.map((player) => {
            const badgeLabel = getPlayerBadgeLabel(player);

            return (
              <GoldgettersCard key={player.id} variant="flush">
                <RosterPortraitFrame
                  fallbackLabel={player.initials}
                  image={player.photo}
                  sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 25vw"
                />
                <ContentCardBody>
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
                </ContentCardBody>
              </GoldgettersCard>
            );
          })}
        </CardCarousel>
      ) : (
        <BodyText size="base" tone="muted">
          {copy.emptyBody}
        </BodyText>
      )}
    </SectionBand>
  );
}
