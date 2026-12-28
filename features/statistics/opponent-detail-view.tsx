import Link from 'next/link';
import {
  GoldgettersCard,
  GoldgettersCardContent,
  GoldgettersCardHeader,
} from '@/components/goldgetters/design/card';
import {
  OpponentStatisticsList,
  OpponentStatisticsRow,
} from '@/components/goldgetters/design/data-table';
import { MediaFrame } from '@/components/goldgetters/design/media-frame';
import {
  BodyText,
  DisplayTitle,
  EditorialLink,
  SectionLabel,
} from '@/components/goldgetters/design/typography';
import { GoldgettersContainer } from '@/components/goldgetters/layout/container';
import { GoldgettersGrid } from '@/components/goldgetters/layout/grid';
import { GoldgettersStack } from '@/components/goldgetters/layout/stack';
import { GoldgettersStage } from '@/components/goldgetters/layout/stage';
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from '@/components/ui/breadcrumb';
import { MatchHistoryTable } from '@/features/matches/match-history-table';
import { formatOpponentLastMatchDate } from '@/lib/statistics-presentation';
import type { PublicOpponentDetail } from './data';

export function OpponentDetailView({
  opponent,
}: {
  opponent: PublicOpponentDetail;
}) {
  const { stats } = opponent;
  const statRows: { label: string; value: string }[] = [
    {
      label: 'Laatste wedstrijd',
      value: formatOpponentLastMatchDate(stats.lastMatchDate),
    },
    { label: 'Aantal wedstrijden', value: String(stats.matchCount) },
    { label: 'Winst', value: String(stats.wins) },
    { label: 'Gelijk', value: String(stats.draws) },
    { label: 'Verlies', value: String(stats.losses) },
    { label: 'Doelpunten voor', value: String(stats.goalsFor) },
    { label: 'Doelpunten tegen', value: String(stats.goalsAgainst) },
    {
      label: 'Doelpuntensaldo',
      value:
        stats.goalDifference > 0
          ? `+${stats.goalDifference}`
          : String(stats.goalDifference),
    },
  ];

  return (
    <GoldgettersStage>
      <GoldgettersContainer spacing="sm">
        <GoldgettersStack gap="xl">
          <GoldgettersStack gap="md">
            <Breadcrumb>
              <BreadcrumbList>
                <BreadcrumbItem>
                  <BreadcrumbLink asChild>
                    <Link href="/statistieken/all#tegenstanders">
                      Statistieken
                    </Link>
                  </BreadcrumbLink>
                </BreadcrumbItem>
                <BreadcrumbSeparator />
                <BreadcrumbItem>
                  <BreadcrumbPage>{opponent.name}</BreadcrumbPage>
                </BreadcrumbItem>
              </BreadcrumbList>
            </Breadcrumb>
            <GoldgettersStack gap="sm">
              <SectionLabel>Tegenstander</SectionLabel>
              <DisplayTitle asChild size="intro">
                <h1>{opponent.name}</h1>
              </DisplayTitle>
            </GoldgettersStack>
          </GoldgettersStack>

          <GoldgettersGrid columns="contentAside" gap="xl">
            <GoldgettersStack gap="xl">
              {opponent.photo ? (
                <MediaFrame
                  image={opponent.photo}
                  variant="teamHero"
                  rounded="xl"
                />
              ) : null}

              <section aria-labelledby="opponent-matches-heading">
                <GoldgettersStack gap="md">
                  <DisplayTitle asChild size="panel">
                    <h2 id="opponent-matches-heading">Wedstrijden</h2>
                  </DisplayTitle>

                  {opponent.matches.length === 0 ? (
                    <GoldgettersCard density="compact">
                      <GoldgettersCardContent spacing="compact">
                        <BodyText size="base" tone="muted">
                          Er zijn nog geen gespeelde wedstrijden tegen{' '}
                          {opponent.name}.
                        </BodyText>
                      </GoldgettersCardContent>
                    </GoldgettersCard>
                  ) : (
                    <MatchHistoryTable
                      label={`Wedstrijden tegen ${opponent.name}`}
                      matches={opponent.matches}
                    />
                  )}
                </GoldgettersStack>
              </section>
            </GoldgettersStack>

            <GoldgettersStack gap="lg">
              {opponent.logo ? (
                <GoldgettersCard density="compact">
                  <GoldgettersCardHeader density="compact">
                    <DisplayTitle asChild size="panel">
                      <h2>Logo</h2>
                    </DisplayTitle>
                  </GoldgettersCardHeader>
                  <GoldgettersCardContent spacing="compact">
                    <MediaFrame image={opponent.logo} variant="crest" />
                  </GoldgettersCardContent>
                </GoldgettersCard>
              ) : null}

              {opponent.website ? (
                <GoldgettersCard density="compact">
                  <GoldgettersCardHeader density="compact">
                    <DisplayTitle asChild size="panel">
                      <h2>Ploeginformatie</h2>
                    </DisplayTitle>
                  </GoldgettersCardHeader>
                  <GoldgettersCardContent spacing="compact">
                    <BodyText size="base">
                      Website:{' '}
                      <EditorialLink
                        href={opponent.website}
                        target="_blank"
                        rel="noopener noreferrer"
                        wrapAnywhere
                      >
                        {opponent.website.replace(/^https?:\/\//, '')}
                      </EditorialLink>
                    </BodyText>
                  </GoldgettersCardContent>
                </GoldgettersCard>
              ) : null}

              <GoldgettersCard density="compact">
                <GoldgettersCardHeader density="compact">
                  <DisplayTitle asChild size="panel">
                    <h2>Ploegstatistieken</h2>
                  </DisplayTitle>
                </GoldgettersCardHeader>
                <GoldgettersCardContent spacing="compact">
                  <OpponentStatisticsList
                    label={`Prestaties van ZVC Goldgetters tegen ${opponent.name}`}
                  >
                    {statRows.map((row) => (
                      <OpponentStatisticsRow
                        key={row.label}
                        label={row.label}
                        value={row.value}
                      />
                    ))}
                  </OpponentStatisticsList>
                </GoldgettersCardContent>
              </GoldgettersCard>
            </GoldgettersStack>
          </GoldgettersGrid>
        </GoldgettersStack>
      </GoldgettersContainer>
    </GoldgettersStage>
  );
}
