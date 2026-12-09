import {
  GoldgettersCard,
  GoldgettersCardContent,
  GoldgettersCardHeader,
} from '@/components/goldgetters/design/card';
import {
  BodyText,
  DisplayTitle,
  SectionLabel,
} from '@/components/goldgetters/design/typography';
import { GoldgettersContainer } from '@/components/goldgetters/layout/container';
import { GoldgettersGrid } from '@/components/goldgetters/layout/grid';
import { GoldgettersStack } from '@/components/goldgetters/layout/stack';
import { GoldgettersStage } from '@/components/goldgetters/layout/stage';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import type { PublicTeamPlayer, TeamRosterData } from './data';

type PlayerGroupProps = {
  headingId: string;
  title: string;
  emptyMessage: string;
  players: PublicTeamPlayer[];
};

function PlayerGroup({
  headingId,
  title,
  emptyMessage,
  players,
}: PlayerGroupProps) {
  return (
    <section aria-labelledby={headingId}>
      <GoldgettersStack gap="md">
        <GoldgettersGrid columns="trailingAuto" align="center" gap="md">
          <DisplayTitle asChild size="panel">
            <h2 id={headingId}>{title}</h2>
          </DisplayTitle>
          <Badge variant="outline">{players.length}</Badge>
        </GoldgettersGrid>

        {players.length === 0 ? (
          <BodyText size="base" tone="muted">
            {emptyMessage}
          </BodyText>
        ) : (
          <GoldgettersGrid columns="three" gap="md">
            {players.map((player) => (
              <GoldgettersCard key={String(player.id)}>
                <GoldgettersCardHeader>
                  <GoldgettersGrid
                    columns="trailingAuto"
                    align="center"
                    gap="sm"
                  >
                    <DisplayTitle asChild size="detail">
                      <h3>{player.name}</h3>
                    </DisplayTitle>
                    {player.shirtNumber !== null ? (
                      <Badge variant="secondary">#{player.shirtNumber}</Badge>
                    ) : null}
                  </GoldgettersGrid>
                </GoldgettersCardHeader>
                <GoldgettersCardContent spacing="compact">
                  <BodyText size="base" tone="muted">
                    {player.teamName ?? 'ZVC Goldgetters'}
                  </BodyText>
                </GoldgettersCardContent>
              </GoldgettersCard>
            ))}
          </GoldgettersGrid>
        )}
      </GoldgettersStack>
    </section>
  );
}

export function TeamIntro() {
  return (
    <GoldgettersStack gap="md">
      <SectionLabel>Selectie</SectionLabel>
      <DisplayTitle asChild size="intro">
        <h1>Ploeg</h1>
      </DisplayTitle>
      <BodyText>
        Maak kennis met de kern- en reservespelers van ZVC Goldgetters.
      </BodyText>
    </GoldgettersStack>
  );
}

export function TeamRosterContent({ roster }: { roster: TeamRosterData }) {
  const isEmpty =
    roster.corePlayers.length === 0 && roster.reservePlayers.length === 0;

  return (
    <>
      <Separator />

      {isEmpty ? (
        <BodyText size="base" tone="muted">
          Er zijn momenteel geen kern- of reservespelers beschikbaar.
        </BodyText>
      ) : (
        <GoldgettersStack gap="lg">
          <PlayerGroup
            headingId="team-core-heading"
            title="Kern"
            emptyMessage="Geen kernspelers gevonden."
            players={roster.corePlayers}
          />
          <Separator />
          <PlayerGroup
            headingId="team-reserve-heading"
            title="Reserves"
            emptyMessage="Geen reservespelers gevonden."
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
      <GoldgettersContainer spacing="md">
        <GoldgettersStack gap="lg">
          <TeamIntro />
          <TeamRosterContent roster={roster} />
        </GoldgettersStack>
      </GoldgettersContainer>
    </GoldgettersStage>
  );
}
