import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import {
  GoldgettersCard,
  GoldgettersCardContent,
  GoldgettersCardHeader,
} from '@/components/goldgetters/design/card';
import { MediaFrame } from '@/components/goldgetters/design/media-frame';
import {
  BackLink,
  BodyText,
  DisplayTitle,
  EditorialLink,
  SectionLabel,
} from '@/components/goldgetters/design/typography';
import { GoldgettersContainer } from '@/components/goldgetters/layout/container';
import { GoldgettersGrid } from '@/components/goldgetters/layout/grid';
import { GoldgettersStack } from '@/components/goldgetters/layout/stack';
import { GoldgettersStage } from '@/components/goldgetters/layout/stage';
import { MatchHistoryTable } from '@/features/matches/match-history-table';
import { formatDate } from '@/lib/date-formatting';
import type { PublicOpponentDetail } from './data';

function formatIsoDay(value: string | null): string {
  return (
    formatDate(value, {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    }) ?? '—'
  );
}

export function OpponentDetailView({
  opponent,
}: {
  opponent: PublicOpponentDetail;
}) {
  const { stats } = opponent;
  const opponentHref = `/statistieken/tegenstanders/${encodeURIComponent(opponent.slug || opponent.id)}`;
  const statRows: { label: string; value: string }[] = [
    { label: 'Laatste wedstrijd', value: formatIsoDay(stats.lastMatchDate) },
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
            <div>
              <BackLink asChild>
                <Link href="/statistieken#tegenstanders">
                  <ArrowLeft size={16} aria-hidden="true" />
                  Terug naar tegenstanders
                </Link>
              </BackLink>
            </div>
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
                      matches={opponent.matches.map((match) => ({
                        ...match,
                        homeTeamHref: match.opponentAtHome
                          ? opponentHref
                          : '/team',
                        awayTeamHref: match.opponentAtHome
                          ? '/team'
                          : opponentHref,
                      }))}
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
                        className="wrap-anywhere"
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
                  <dl
                    aria-label={`Prestaties van ZVC Goldgetters tegen ${opponent.name}`}
                    className="divide-y divide-brand-border"
                  >
                    {statRows.map((row) => (
                      <div
                        key={row.label}
                        className="flex items-center justify-between gap-4 py-2"
                      >
                        <dt className="text-sm text-brand-copy">{row.label}</dt>
                        <dd className="text-sm font-semibold tabular-nums">
                          {row.value}
                        </dd>
                      </div>
                    ))}
                  </dl>
                </GoldgettersCardContent>
              </GoldgettersCard>
            </GoldgettersStack>
          </GoldgettersGrid>
        </GoldgettersStack>
      </GoldgettersContainer>
    </GoldgettersStage>
  );
}
