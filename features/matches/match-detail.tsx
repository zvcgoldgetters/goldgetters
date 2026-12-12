import Link from 'next/link';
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
import type { PublicMatchDetail, PublicMatchEvent } from './data';
import { formatMatchDate, formatMatchTeams } from './matches-list';

const EVENT_TYPE_LABELS: Record<PublicMatchEvent['eventType'], string> = {
  goal: 'Doelpunt',
  'yellow-card': 'Gele kaart',
  'red-card': 'Rode kaart',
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

export function MatchDetail({ match }: { match: PublicMatchDetail }) {
  const hasScore = match.homeScore !== null && match.awayScore !== null;
  const heading = formatMatchTeams(match);

  return (
    <GoldgettersStage variant="spotlight">
      <GoldgettersContainer spacing="md">
        <GoldgettersStack gap="lg">
          <BodyText size="base" tone="muted">
            <Link href="/wedstrijden">&larr; Terug naar wedstrijden</Link>
          </BodyText>

          <GoldgettersStack gap="md">
            <GoldgettersGrid flow="col" autoCols="max" align="center" gap="md">
              <SectionLabel>{formatMatchDate(match.date)}</SectionLabel>
              {match.seasonName ? (
                <Badge variant="outline">{match.seasonName}</Badge>
              ) : null}
              {match.leagueName ? (
                <Badge variant="outline">{match.leagueName}</Badge>
              ) : null}
            </GoldgettersGrid>

            <DisplayTitle asChild size="intro">
              <h1>{heading}</h1>
            </DisplayTitle>

            {hasScore ? (
              <GoldgettersGrid flow="col" autoCols="max" align="center">
                <Badge variant="secondary">
                  Uitslag: {match.homeScore} - {match.awayScore}
                </Badge>
              </GoldgettersGrid>
            ) : null}
          </GoldgettersStack>

          <Separator />

          {match.venue ? (
            <section aria-labelledby="match-venue-heading">
              <GoldgettersCard>
                <GoldgettersCardHeader>
                  <DisplayTitle asChild size="panel">
                    <h2 id="match-venue-heading">Locatie</h2>
                  </DisplayTitle>
                </GoldgettersCardHeader>
                <GoldgettersCardContent spacing="compact">
                  <GoldgettersStack gap="sm">
                    <BodyText size="base">{match.venue.name}</BodyText>
                    {match.venue.address ? (
                      <BodyText size="base" tone="muted">
                        {match.venue.address}
                      </BodyText>
                    ) : null}
                    {match.venue.mapUrl ? (
                      <BodyText size="base">
                        <a
                          href={match.venue.mapUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          Bekijk op kaart
                        </a>
                      </BodyText>
                    ) : null}
                  </GoldgettersStack>
                </GoldgettersCardContent>
              </GoldgettersCard>
            </section>
          ) : null}

          <GoldgettersGrid columns="two" gap="lg">
            <section aria-labelledby="match-appearances-heading">
              <GoldgettersCard>
                <GoldgettersCardHeader>
                  <GoldgettersGrid
                    columns="trailingAuto"
                    align="center"
                    gap="sm"
                  >
                    <DisplayTitle asChild size="panel">
                      <h2 id="match-appearances-heading">Opstelling</h2>
                    </DisplayTitle>
                    <Badge variant="outline">{match.appearances.length}</Badge>
                  </GoldgettersGrid>
                </GoldgettersCardHeader>
                <GoldgettersCardContent spacing="compact">
                  {match.appearances.length === 0 ? (
                    <BodyText size="base" tone="muted">
                      Geen opstelling beschikbaar.
                    </BodyText>
                  ) : (
                    <GoldgettersStack gap="sm">
                      {match.appearances.map((player) => (
                        <GoldgettersGrid
                          key={String(player.id)}
                          columns="trailingAuto"
                          align="center"
                          gap="sm"
                        >
                          <BodyText size="base">{player.name}</BodyText>
                          {player.shirtNumber !== null ? (
                            <Badge variant="secondary">
                              #{player.shirtNumber}
                            </Badge>
                          ) : null}
                        </GoldgettersGrid>
                      ))}
                    </GoldgettersStack>
                  )}
                </GoldgettersCardContent>
              </GoldgettersCard>
            </section>

            <section aria-labelledby="match-events-heading">
              <GoldgettersCard>
                <GoldgettersCardHeader>
                  <GoldgettersGrid
                    columns="trailingAuto"
                    align="center"
                    gap="sm"
                  >
                    <DisplayTitle asChild size="panel">
                      <h2 id="match-events-heading">Wedstrijdverloop</h2>
                    </DisplayTitle>
                    <Badge variant="outline">{match.events.length}</Badge>
                  </GoldgettersGrid>
                </GoldgettersCardHeader>
                <GoldgettersCardContent spacing="compact">
                  {match.events.length === 0 ? (
                    <BodyText size="base" tone="muted">
                      Geen wedstrijdgebeurtenissen geregistreerd.
                    </BodyText>
                  ) : (
                    <GoldgettersStack gap="md">
                      {match.events.map((event) => (
                        <GoldgettersStack key={event.id} gap="sm">
                          <GoldgettersGrid
                            flow="col"
                            autoCols="max"
                            align="center"
                            gap="sm"
                          >
                            {event.minute !== null ? (
                              <Badge variant="secondary">
                                {event.minute}&apos;
                              </Badge>
                            ) : null}
                            <BodyText size="base">
                              {describeMatchEvent(event)}
                            </BodyText>
                            {event.playerName ? (
                              <BodyText size="base" tone="muted">
                                &mdash; {event.playerName}
                              </BodyText>
                            ) : null}
                          </GoldgettersGrid>
                          {event.assistPlayerName ? (
                            <BodyText size="base" tone="muted">
                              Assist: {event.assistPlayerName}
                            </BodyText>
                          ) : null}
                          {event.notes ? (
                            <BodyText size="base" tone="muted">
                              {event.notes}
                            </BodyText>
                          ) : null}
                        </GoldgettersStack>
                      ))}
                    </GoldgettersStack>
                  )}
                </GoldgettersCardContent>
              </GoldgettersCard>
            </section>
          </GoldgettersGrid>
        </GoldgettersStack>
      </GoldgettersContainer>
    </GoldgettersStage>
  );
}
