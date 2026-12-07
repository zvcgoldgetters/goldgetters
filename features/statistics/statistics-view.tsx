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
import type { PublicStatisticsData } from './data';

type SummaryMetricProps = {
  label: string;
  value: number;
};

function SummaryMetric({ label, value }: SummaryMetricProps) {
  return (
    <GoldgettersCard>
      <GoldgettersCardHeader>
        <SectionLabel>{label}</SectionLabel>
      </GoldgettersCardHeader>
      <GoldgettersCardContent spacing="compact">
        <DisplayTitle asChild size="panel">
          <p>{value}</p>
        </DisplayTitle>
      </GoldgettersCardContent>
    </GoldgettersCard>
  );
}

export function StatisticsView({ data }: { data: PublicStatisticsData }) {
  const hasStats = data.matchCount > 0 || data.players.length > 0;

  return (
    <GoldgettersStage variant="spotlight">
      <GoldgettersContainer spacing="md">
        <GoldgettersStack gap="lg">
          <GoldgettersStack gap="md">
            <SectionLabel>Cijfers &amp; Seizoenen</SectionLabel>
            <DisplayTitle asChild size="intro">
              <h1>Statistieken</h1>
            </DisplayTitle>
            <BodyText>
              Doelpunten, assists, kaarten en gespeelde wedstrijden van ZVC
              Goldgetters.
            </BodyText>
          </GoldgettersStack>

          {data.seasons.length > 0 ? (
            <nav aria-label="Seizoensfilter">
              <GoldgettersGrid flow="col" autoCols="max" gap="sm">
                <Link href="/statistieken">
                  <Badge
                    variant={
                      data.selectedSeasonId === null ? 'default' : 'outline'
                    }
                  >
                    Alle seizoenen
                  </Badge>
                </Link>
                {data.seasons.map((season) => (
                  <Link
                    key={String(season.id)}
                    href={`/statistieken?seizoen=${encodeURIComponent(String(season.id))}`}
                  >
                    <Badge
                      variant={
                        data.selectedSeasonId === String(season.id)
                          ? 'default'
                          : 'outline'
                      }
                    >
                      {season.name}
                    </Badge>
                  </Link>
                ))}
              </GoldgettersGrid>
            </nav>
          ) : null}

          <Separator />

          {!hasStats ? (
            <BodyText size="base" tone="muted">
              Er zijn momenteel geen wedstrijdstatistieken beschikbaar.
            </BodyText>
          ) : (
            <GoldgettersStack gap="lg">
              <section aria-labelledby="team-totals-heading">
                <GoldgettersStack gap="md">
                  <DisplayTitle asChild size="panel">
                    <h2 id="team-totals-heading">Ploegtotalen</h2>
                  </DisplayTitle>
                  <GoldgettersGrid columns="three" gap="md">
                    <SummaryMetric
                      label="Wedstrijden"
                      value={data.matchCount}
                    />
                    <SummaryMetric
                      label="Doelpunten"
                      value={data.team.totalGoalsFor}
                    />
                    <SummaryMetric label="Assists" value={data.team.assists} />
                    <SummaryMetric
                      label="Gele kaarten"
                      value={data.team.yellowCards}
                    />
                    <SummaryMetric
                      label="Rode kaarten"
                      value={data.team.redCards}
                    />
                  </GoldgettersGrid>
                </GoldgettersStack>
              </section>

              <Separator />

              <section aria-labelledby="player-stats-heading">
                <GoldgettersStack gap="md">
                  <GoldgettersGrid
                    columns="trailingAuto"
                    align="center"
                    gap="md"
                  >
                    <DisplayTitle asChild size="panel">
                      <h2 id="player-stats-heading">Spelersstatistieken</h2>
                    </DisplayTitle>
                    <Badge variant="outline">{data.players.length}</Badge>
                  </GoldgettersGrid>

                  {data.players.length === 0 ? (
                    <BodyText size="base" tone="muted">
                      Geen spelersstatistieken gevonden voor deze selectie.
                    </BodyText>
                  ) : (
                    <GoldgettersGrid columns="two" gap="md">
                      {data.players.map((player) => (
                        <GoldgettersCard key={String(player.playerId)}>
                          <GoldgettersCardHeader>
                            <GoldgettersGrid
                              columns="trailingAuto"
                              align="center"
                              gap="sm"
                            >
                              <DisplayTitle asChild size="detail">
                                <h3>{player.playerName}</h3>
                              </DisplayTitle>
                              {player.shirtNumber !== null ? (
                                <Badge variant="secondary">
                                  #{player.shirtNumber}
                                </Badge>
                              ) : null}
                            </GoldgettersGrid>
                          </GoldgettersCardHeader>
                          <GoldgettersCardContent spacing="compact">
                            <GoldgettersGrid flow="col" autoCols="max" gap="sm">
                              <Badge variant="outline">
                                Wed: {player.appearances}
                              </Badge>
                              <Badge variant="secondary">
                                Goals: {player.goals}
                              </Badge>
                              <Badge variant="outline">
                                Assists: {player.assists}
                              </Badge>
                              <Badge variant="outline">
                                Geel: {player.yellowCards}
                              </Badge>
                              <Badge variant="outline">
                                Rood: {player.redCards}
                              </Badge>
                            </GoldgettersGrid>
                          </GoldgettersCardContent>
                        </GoldgettersCard>
                      ))}
                    </GoldgettersGrid>
                  )}
                </GoldgettersStack>
              </section>
            </GoldgettersStack>
          )}
        </GoldgettersStack>
      </GoldgettersContainer>
    </GoldgettersStage>
  );
}
