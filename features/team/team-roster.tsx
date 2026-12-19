import Link from 'next/link';
import { GoldgettersBadge } from '@/components/goldgetters/design/badge';
import {
  GoldgettersCard,
  GoldgettersCardContent,
  GoldgettersCardHeader,
} from '@/components/goldgetters/design/card';
import { MediaFrame } from '@/components/goldgetters/design/media-frame';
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
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import type {
  PublicBirthday,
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

const CORE_GRID_COLUMNS = 4;
const BALANCING_REMAINDER = 3;

function formatShirtNumber(value: number): string {
  return `#${String(value).padStart(2, '0')}`;
}

function getCoreBadgeLabel(player: PublicTeamPlayer): string | null {
  if (player.clubRole && player.clubRole !== 'player') {
    return ROLE_LABELS[player.clubRole];
  }
  if (player.position) {
    return POSITION_LABELS[player.position];
  }
  return null;
}

function HeroBand({ hero }: { hero: TeamHeroData }) {
  return (
    <GoldgettersGrid columns="contentAside" gap="md">
      <GoldgettersCard variant="flush">
        <MediaFrame
          fallbackLabel="ZVC"
          image={hero.image}
          preload
          sizes="(max-width: 1024px) 100vw, 65vw"
          variant="card"
        />
        <GoldgettersCardContent spacing="compact">
          <GoldgettersToolbar>
            <BodyText size="detail" tone="muted">
              {hero.coreCount} kernspelers · {hero.reserveCount} reserven
            </BodyText>
            {hero.leagueName ? (
              <Badge variant="outline">{hero.leagueName}</Badge>
            ) : null}
          </GoldgettersToolbar>
        </GoldgettersCardContent>
      </GoldgettersCard>

      <GoldgettersCard>
        <GoldgettersCardHeader>
          <DisplayTitle asChild size="detail">
            <h2>Uitrusting &amp; Schild</h2>
          </DisplayTitle>
        </GoldgettersCardHeader>
        <GoldgettersCardContent spacing="compact">
          <GoldgettersGrid columns="twoSm" gap="sm">
            <GoldgettersStack gap="sm">
              <MediaFrame
                fallbackLabel="ZVC"
                image={hero.logo}
                sizes="140px"
                variant="square"
              />
              <BodyText size="detail" tone="muted">
                Schild
              </BodyText>
            </GoldgettersStack>
            <GoldgettersStack gap="sm">
              <MediaFrame
                fallbackLabel="KIT"
                image={hero.kitImage}
                sizes="140px"
                variant="square"
              />
              <BodyText size="detail" tone="muted">
                Uitrusting
              </BodyText>
            </GoldgettersStack>
          </GoldgettersGrid>
        </GoldgettersCardContent>
      </GoldgettersCard>
    </GoldgettersGrid>
  );
}

function CorePlayerCard({ player }: { player: PublicTeamPlayer }) {
  const badgeLabel = getCoreBadgeLabel(player);
  const metaParts = [
    player.age !== null ? `${player.age} j` : null,
    player.joinedYear !== null ? `Lid sinds ${player.joinedYear}` : null,
  ].filter((part): part is string => part !== null);

  return (
    <GoldgettersCard variant="flush">
      <MediaFrame
        fallbackLabel={player.initials}
        image={player.photo}
        sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 25vw"
        variant="portrait"
      />
      <GoldgettersCardContent spacing="compact">
        <GoldgettersStack gap="sm">
          <GoldgettersToolbar>
            {badgeLabel ? (
              <GoldgettersBadge tone="gold">{badgeLabel}</GoldgettersBadge>
            ) : (
              <span />
            )}
            {player.shirtNumber !== null ? (
              <MonoText>{formatShirtNumber(player.shirtNumber)}</MonoText>
            ) : null}
          </GoldgettersToolbar>
          <DisplayTitle asChild size="detail">
            <h3>{player.name}</h3>
          </DisplayTitle>
          {metaParts.length > 0 ? (
            <BodyText size="detail" tone="muted">
              {metaParts.join(' · ')}
            </BodyText>
          ) : null}
        </GoldgettersStack>
      </GoldgettersCardContent>
    </GoldgettersCard>
  );
}

function CoreSummaryCard({
  corePlayers,
  reserveCount,
}: {
  corePlayers: PublicTeamPlayer[];
  reserveCount: number;
}) {
  const goalkeepers = corePlayers.filter(
    (player) => player.position === 'goalkeeper',
  ).length;
  const outfield = corePlayers.filter(
    (player) => player.position === 'outfield',
  ).length;

  return (
    <GoldgettersCard variant="warm">
      <GoldgettersCardHeader>
        <DisplayTitle asChild size="detail">
          <h3>Kernoverzicht</h3>
        </DisplayTitle>
      </GoldgettersCardHeader>
      <GoldgettersCardContent spacing="compact">
        <GoldgettersStack gap="sm">
          <GoldgettersToolbar>
            <BodyText size="detail" tone="muted">
              Kern
            </BodyText>
            <MonoText>{corePlayers.length}</MonoText>
          </GoldgettersToolbar>
          <GoldgettersToolbar>
            <BodyText size="detail" tone="muted">
              Doelmannen
            </BodyText>
            <MonoText>{goalkeepers}</MonoText>
          </GoldgettersToolbar>
          <GoldgettersToolbar>
            <BodyText size="detail" tone="muted">
              Veldspelers
            </BodyText>
            <MonoText>{outfield}</MonoText>
          </GoldgettersToolbar>
          <Separator />
          <GoldgettersToolbar>
            <BodyText size="detail" tone="muted">
              Reserven
            </BodyText>
            <MonoText>{reserveCount}</MonoText>
          </GoldgettersToolbar>
        </GoldgettersStack>
      </GoldgettersCardContent>
    </GoldgettersCard>
  );
}

function BirthdaySidebar({ birthdays }: { birthdays: PublicBirthday[] }) {
  return (
    <GoldgettersStack gap="md">
      <GoldgettersCard>
        <GoldgettersCardHeader>
          <DisplayTitle asChild size="detail">
            <h2>Verjaardagskalender</h2>
          </DisplayTitle>
        </GoldgettersCardHeader>
        <GoldgettersCardContent spacing="compact">
          {birthdays.length === 0 ? (
            <BodyText size="detail" tone="muted">
              Geen verjaardagen beschikbaar.
            </BodyText>
          ) : (
            <GoldgettersStack gap="sm">
              {birthdays.map((entry) => (
                <GoldgettersToolbar key={String(entry.id)}>
                  <GoldgettersGrid columns="leadingAuto" gap="sm">
                    <MonoText>{entry.dayMonth}</MonoText>
                    <BodyText size="detail">{entry.name}</BodyText>
                  </GoldgettersGrid>
                  {entry.age !== null ? (
                    <Badge variant="outline">{entry.age} j</Badge>
                  ) : null}
                </GoldgettersToolbar>
              ))}
            </GoldgettersStack>
          )}
        </GoldgettersCardContent>
      </GoldgettersCard>

      <Button asChild variant="outline">
        <Link href="/wedstrijden">Bekijk wedstrijdkalender →</Link>
      </Button>
    </GoldgettersStack>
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
        <h1>Selectie &amp; Ploeg.</h1>
      </DisplayTitle>
      <BodyText tone="muted">
        Maak kennis met de kern- en reservespelers van ZVC Goldgetters.
      </BodyText>
    </GoldgettersStack>
  );
}

export function TeamRosterContent({ roster }: { roster: TeamRosterData }) {
  const isEmpty =
    roster.corePlayers.length === 0 && roster.reservePlayers.length === 0;
  const birthdays = roster.birthdays ?? [];
  const showSummaryCard =
    roster.corePlayers.length > 0 &&
    roster.corePlayers.length % CORE_GRID_COLUMNS === BALANCING_REMAINDER;

  return (
    <>
      {isEmpty ? (
        <BodyText size="base" tone="muted">
          Er zijn momenteel geen kern- of reservespelers beschikbaar.
        </BodyText>
      ) : (
        <GoldgettersStack gap="lg">
          {roster.hero ? <HeroBand hero={roster.hero} /> : null}

          <section aria-labelledby="team-core-heading">
            <GoldgettersStack gap="md">
              <GoldgettersGrid columns="trailingAuto" align="center" gap="md">
                <DisplayTitle asChild size="panel">
                  <h2 id="team-core-heading">Spelerskern</h2>
                </DisplayTitle>
                <Badge variant="outline">{roster.corePlayers.length}</Badge>
              </GoldgettersGrid>

              {roster.corePlayers.length === 0 ? (
                <BodyText size="base" tone="muted">
                  Geen kernspelers gevonden.
                </BodyText>
              ) : (
                <GoldgettersGrid columns="four" gap="md">
                  {roster.corePlayers.map((player) => (
                    <CorePlayerCard key={String(player.id)} player={player} />
                  ))}
                  {showSummaryCard ? (
                    <CoreSummaryCard
                      corePlayers={roster.corePlayers}
                      reserveCount={roster.reservePlayers.length}
                    />
                  ) : null}
                </GoldgettersGrid>
              )}
            </GoldgettersStack>
          </section>

          <Separator />

          <GoldgettersGrid columns="contentAside" gap="lg">
            <ReserveTable players={roster.reservePlayers} />
            <BirthdaySidebar birthdays={birthdays} />
          </GoldgettersGrid>
        </GoldgettersStack>
      )}
    </>
  );
}

export function TeamRoster({ roster }: { roster: TeamRosterData }) {
  return (
    <GoldgettersStage variant="spotlight">
      <GoldgettersContainer spacing="md">
        <GoldgettersStack gap="lg">
          <TeamIntro leagueName={roster.hero?.leagueName} />
          <TeamRosterContent roster={roster} />
        </GoldgettersStack>
      </GoldgettersContainer>
    </GoldgettersStage>
  );
}
