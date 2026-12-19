import Link from 'next/link';
import { ArrowLeft, MapPin } from 'lucide-react';
import { GoldgettersBadge } from '@/components/goldgetters/design/badge';
import {
  GoldgettersCard,
  GoldgettersCardContent,
  GoldgettersCardHeader,
} from '@/components/goldgetters/design/card';
import {
  BackLink,
  BodyText,
  DisplayTitle,
  InlineActionLink,
  MonoText,
} from '@/components/goldgetters/design/typography';
import { GoldgettersContainer } from '@/components/goldgetters/layout/container';
import { GoldgettersGrid } from '@/components/goldgetters/layout/grid';
import { GoldgettersStack } from '@/components/goldgetters/layout/stack';
import { GoldgettersStage } from '@/components/goldgetters/layout/stage';
import { GoldgettersToolbarGroup } from '@/components/goldgetters/layout/toolbar';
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
    <GoldgettersStage>
      <GoldgettersContainer spacing="sm" width="editorial">
        <GoldgettersStack gap="lg">
          <div>
            <BackLink asChild>
              <Link href="/wedstrijden">
                <ArrowLeft size={16} aria-hidden="true" />
                Terug naar wedstrijden
              </Link>
            </BackLink>
          </div>

          <GoldgettersCard variant="warm">
            <GoldgettersCardHeader>
              <GoldgettersStack gap="md">
                <GoldgettersToolbarGroup>
                  <MonoText>
                    <time dateTime={match.date}>
                      {formatMatchDate(match.date)}
                    </time>
                  </MonoText>
                  {match.seasonName ? (
                    <GoldgettersBadge tone="gold">
                      {match.seasonName}
                    </GoldgettersBadge>
                  ) : null}
                  {match.leagueName ? (
                    <GoldgettersBadge tone="subtle">
                      {match.leagueName}
                    </GoldgettersBadge>
                  ) : null}
                </GoldgettersToolbarGroup>

                <DisplayTitle asChild size="intro">
                  <h1>{heading}</h1>
                </DisplayTitle>

                {hasScore ? (
                  <GoldgettersToolbarGroup>
                    <GoldgettersBadge tone="gold">
                      Uitslag: {match.homeScore} - {match.awayScore}
                    </GoldgettersBadge>
                  </GoldgettersToolbarGroup>
                ) : null}
              </GoldgettersStack>
            </GoldgettersCardHeader>
          </GoldgettersCard>

          <Separator />

          {match.venue ? (
            <section aria-labelledby="match-venue-heading">
              <GoldgettersCard variant="default">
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
                      <InlineActionLink
                        href={match.venue.mapUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        <MapPin size={14} aria-hidden="true" />
                        Bekijk op kaart
                      </InlineActionLink>
                    ) : null}
                  </GoldgettersStack>
                </GoldgettersCardContent>
              </GoldgettersCard>
            </section>
          ) : null}

          <GoldgettersGrid columns="two" gap="lg">
            <section aria-labelledby="match-appearances-heading">
              <GoldgettersCard variant="default">
                <GoldgettersCardHeader>
                  <GoldgettersToolbarGroup>
                    <DisplayTitle asChild size="panel">
                      <h2 id="match-appearances-heading">Opstelling</h2>
                    </DisplayTitle>
                    <GoldgettersBadge tone="subtle">
                      {match.appearances.length}
                    </GoldgettersBadge>
                  </GoldgettersToolbarGroup>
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
                            <MonoText>#{player.shirtNumber}</MonoText>
                          ) : null}
                        </GoldgettersGrid>
                      ))}
                    </GoldgettersStack>
                  )}
                </GoldgettersCardContent>
              </GoldgettersCard>
            </section>

            <section aria-labelledby="match-events-heading">
              <GoldgettersCard variant="default">
                <GoldgettersCardHeader>
                  <GoldgettersToolbarGroup>
                    <DisplayTitle asChild size="panel">
                      <h2 id="match-events-heading">Wedstrijdverloop</h2>
                    </DisplayTitle>
                    <GoldgettersBadge tone="subtle">
                      {match.events.length}
                    </GoldgettersBadge>
                  </GoldgettersToolbarGroup>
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
                          <GoldgettersToolbarGroup>
                            {event.minute !== null ? (
                              <GoldgettersBadge tone="subtle">
                                <MonoText>{event.minute}&apos;</MonoText>
                              </GoldgettersBadge>
                            ) : null}
                            <BodyText size="base">
                              {describeMatchEvent(event)}
                            </BodyText>
                            {event.playerName ? (
                              <BodyText size="base" tone="muted">
                                &mdash; {event.playerName}
                              </BodyText>
                            ) : null}
                          </GoldgettersToolbarGroup>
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
