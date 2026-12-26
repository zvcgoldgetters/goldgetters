'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, useTransition, type ReactNode } from 'react';
import {
  GoldgettersCard,
  GoldgettersCardContent,
  GoldgettersCardHeader,
} from '@/components/goldgetters/design/card';
import { GoldgettersContainer } from '@/components/goldgetters/layout/container';
import { GoldgettersGrid } from '@/components/goldgetters/layout/grid';
import { GoldgettersStack } from '@/components/goldgetters/layout/stack';
import { GoldgettersStage } from '@/components/goldgetters/layout/stage';
import {
  GoldgettersAnchorNav,
  GoldgettersToolbar,
  GoldgettersToolbarGroup,
} from '@/components/goldgetters/layout/toolbar';
import {
  StatisticsGoalBalance,
  StatisticsMinuteDistribution,
  StatisticsOutcomeBreakdown,
} from './statistics-charts';
import {
  BodyText,
  DisplayTitle,
  SectionLabel,
} from '@/components/goldgetters/design/typography';
import { Button } from '@/components/ui/button';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import type { PublicOpponentStatsRow, PublicStatisticsData } from './data';
import { OpponentsTable } from './opponents-table';
import { ScorersTable } from './scorers-table';
import { buildStatisticsSeasonHref, SeasonSelect } from './season-select';
import { VenuesTable } from './venues-table';

export function StatisticsIntro() {
  return (
    <GoldgettersStack gap="md">
      <DisplayTitle asChild size="intro">
        <h1>Statistieken</h1>
      </DisplayTitle>
      <BodyText>
        Doelpunten, assists, kaarten en gespeelde wedstrijden van ZVC
        Goldgetters — opgesplitst in competitie en vriendschappelijke
        wedstrijden.
      </BodyText>
    </GoldgettersStack>
  );
}

type MatchCategory = 'competition' | 'friendly';

export function StatisticsContent({
  data,
  opponents,
}: {
  data: PublicStatisticsData;
  opponents?: readonly PublicOpponentStatsRow[];
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [pendingSeasonId, setPendingSeasonId] = useState<string | null>(null);
  const [category, setCategory] = useState<MatchCategory>('competition');
  const hasStats = data.matchCount > 0 || data.players.length > 0;
  const activeSeasonId = isPending ? pendingSeasonId : data.selectedSeasonId;
  const showSections = hasStats;
  const showOpponents =
    data.selectedSeasonId === null && opponents !== undefined;
  const activePlayers = data.playersByCategory[category];
  const activeResults = data.results[category];
  const activeGoalMinutes = data.goalMinutesByCategory[category];
  const activeVenues = data.venuesByCategory[category];
  const categoryLabel =
    category === 'competition' ? 'Competitie' : 'Vriendschappelijk';
  const showMinuteSection = activeGoalMinutes.length > 0;

  const handleSeasonChange = (nextSeasonId: string | null) => {
    setPendingSeasonId(nextSeasonId);
    startTransition(() => {
      router.push(buildStatisticsSeasonHref(nextSeasonId));
    });
  };

  return (
    <GoldgettersStack gap="xl">
      {data.seasons.length > 0 || hasStats ? (
        <GoldgettersToolbar>
          <GoldgettersToolbarGroup>
            {data.seasons.length > 0 ? (
              <SeasonSelect
                seasons={data.seasons}
                selectedSeasonId={activeSeasonId}
                onSeasonChange={handleSeasonChange}
                disabled={isPending}
              />
            ) : null}
            {showSections ? (
              <Tabs
                value={category}
                onValueChange={(value) =>
                  setCategory(value === 'friendly' ? 'friendly' : 'competition')
                }
              >
                <TabsList aria-label="Wedstrijdtype">
                  <TabsTrigger value="competition">Competitie</TabsTrigger>
                  <TabsTrigger value="friendly">Vriendschappelijk</TabsTrigger>
                </TabsList>
              </Tabs>
            ) : null}
          </GoldgettersToolbarGroup>

          <GoldgettersToolbarGroup>
            {showSections ? (
              <GoldgettersAnchorNav aria-label="Sectienavigatie">
                <Button variant="ghost" size="sm" asChild>
                  <Link href="#topschutters">Algemeen</Link>
                </Button>
                <Button variant="ghost" size="sm" asChild>
                  <Link href="#resultaten">Resultaten</Link>
                </Button>
                {showMinuteSection ? (
                  <Button variant="ghost" size="sm" asChild>
                    <Link href="#tijdstip">Tijdstip</Link>
                  </Button>
                ) : null}
                <Button variant="ghost" size="sm" asChild>
                  <Link href="#zalen">Zalen</Link>
                </Button>
                {showOpponents ? (
                  <Button variant="ghost" size="sm" asChild>
                    <Link href="#tegenstanders">Tegenstanders</Link>
                  </Button>
                ) : null}
              </GoldgettersAnchorNav>
            ) : null}
          </GoldgettersToolbarGroup>
        </GoldgettersToolbar>
      ) : null}

      {!showSections ? (
        <BodyText size="base" tone="muted">
          Er zijn momenteel geen wedstrijdstatistieken beschikbaar.
        </BodyText>
      ) : (
        <GoldgettersStack gap="xl">
          <section id="topschutters" aria-labelledby="topschutters-heading">
            <GoldgettersStack gap="md">
              <GoldgettersStack gap="sm">
                <SectionLabel>Aanvallend rendement</SectionLabel>
                <DisplayTitle asChild size="panel">
                  <h2 id="topschutters-heading">Topschutters</h2>
                </DisplayTitle>
              </GoldgettersStack>

              <GoldgettersCard>
                <GoldgettersCardContent>
                  <ScorersTable
                    players={activePlayers}
                    emptyMessage={
                      category === 'competition'
                        ? 'Geen spelersstatistieken gevonden voor competitiewedstrijden.'
                        : 'Geen spelersstatistieken gevonden voor vriendschappelijke wedstrijden.'
                    }
                  />
                </GoldgettersCardContent>
              </GoldgettersCard>
            </GoldgettersStack>
          </section>

          <section id="resultaten" aria-labelledby="resultaten-heading">
            <GoldgettersStack gap="md">
              <GoldgettersStack gap="sm">
                <SectionLabel>Balans</SectionLabel>
                <DisplayTitle asChild size="panel">
                  <h2 id="resultaten-heading">Resultaten</h2>
                </DisplayTitle>
              </GoldgettersStack>

              <GoldgettersGrid columns="two" gap="lg">
                <GoldgettersCard variant="warm">
                  <GoldgettersCardContent>
                    <StatisticsOutcomeBreakdown
                      title={categoryLabel}
                      matchCount={activeResults.matchCount}
                      wins={activeResults.wins}
                      draws={activeResults.draws}
                      losses={activeResults.losses}
                    />
                  </GoldgettersCardContent>
                </GoldgettersCard>
                <GoldgettersCard>
                  <GoldgettersCardContent>
                    <StatisticsGoalBalance
                      title={categoryLabel}
                      matchCount={activeResults.matchCount}
                      goalsFor={activeResults.goalsFor}
                      goalsAgainst={activeResults.goalsAgainst}
                    />
                  </GoldgettersCardContent>
                </GoldgettersCard>
              </GoldgettersGrid>
            </GoldgettersStack>
          </section>

          {showMinuteSection ? (
            <section id="tijdstip" aria-labelledby="tijdstip-heading">
              <GoldgettersStack gap="md">
                <GoldgettersStack gap="sm">
                  <SectionLabel>Minuut per minuut</SectionLabel>
                  <DisplayTitle asChild size="panel">
                    <h2 id="tijdstip-heading">Tijdstip van doelpunten</h2>
                  </DisplayTitle>
                </GoldgettersStack>

                <GoldgettersCard>
                  <GoldgettersCardHeader>
                    <DisplayTitle asChild size="detail">
                      <h3>Doelpunten en tegendoelpunten</h3>
                    </DisplayTitle>
                    <BodyText size="base" tone="muted">
                      {activeGoalMinutes.reduce(
                        (sum, bucket) => sum + bucket.scored,
                        0,
                      )}{' '}
                      doelpunten ·{' '}
                      {activeGoalMinutes.reduce(
                        (sum, bucket) => sum + bucket.conceded,
                        0,
                      )}{' '}
                      tegendoelpunten
                    </BodyText>
                  </GoldgettersCardHeader>
                  <GoldgettersCardContent>
                    <StatisticsMinuteDistribution buckets={activeGoalMinutes} />
                  </GoldgettersCardContent>
                </GoldgettersCard>
              </GoldgettersStack>
            </section>
          ) : null}

          <section id="zalen" aria-labelledby="zalen-heading">
            <GoldgettersStack gap="md">
              <GoldgettersStack gap="sm">
                <SectionLabel>Accommodaties</SectionLabel>
                <DisplayTitle asChild size="panel">
                  <h2 id="zalen-heading">Zalen</h2>
                </DisplayTitle>
              </GoldgettersStack>

              <GoldgettersCard>
                <GoldgettersCardContent spacing="compact">
                  <VenuesTable
                    venues={activeVenues}
                    emptyMessage="Geen zaalstatistieken gevonden voor dit seizoen."
                  />
                </GoldgettersCardContent>
              </GoldgettersCard>
            </GoldgettersStack>
          </section>

          {showOpponents ? (
            <section id="tegenstanders" aria-labelledby="tegenstanders-heading">
              <GoldgettersStack gap="md">
                <GoldgettersStack gap="sm">
                  <SectionLabel>Onderlinge balans</SectionLabel>
                  <DisplayTitle asChild size="panel">
                    <h2 id="tegenstanders-heading">Tegenstanders</h2>
                  </DisplayTitle>
                </GoldgettersStack>

                <GoldgettersCard>
                  <GoldgettersCardContent spacing="compact">
                    <OpponentsTable opponents={opponents} />
                  </GoldgettersCardContent>
                </GoldgettersCard>
              </GoldgettersStack>
            </section>
          ) : null}
        </GoldgettersStack>
      )}
    </GoldgettersStack>
  );
}

export function StatisticsPageLayout({ children }: { children: ReactNode }) {
  return (
    <GoldgettersStage variant="spotlight">
      <GoldgettersContainer spacing="sm">
        <GoldgettersStack gap="xl">
          <StatisticsIntro />
          {children}
        </GoldgettersStack>
      </GoldgettersContainer>
    </GoldgettersStage>
  );
}
