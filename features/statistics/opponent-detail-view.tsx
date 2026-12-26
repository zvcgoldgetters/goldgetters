import Link from 'next/link';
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
  SectionLabel,
} from '@/components/goldgetters/design/typography';
import { GoldgettersContainer } from '@/components/goldgetters/layout/container';
import { GoldgettersStack } from '@/components/goldgetters/layout/stack';
import { GoldgettersStage } from '@/components/goldgetters/layout/stage';
import { Button } from '@/components/ui/button';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { formatDate } from '@/lib/date-formatting';
import type { PublicOpponentDetail } from './data';

function formatMatchDate(value: string | null): string {
  return (
    formatDate(value, {
      weekday: 'short',
      day: '2-digit',
      month: '2-digit',
      year: '2-digit',
    }) ?? 'Datum onbekend'
  );
}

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
              <Button variant="outline" size="sm" asChild>
                <Link href="/statistieken#tegenstanders">
                  Terug naar tegenstanders
                </Link>
              </Button>
            </div>
            <SectionLabel>Tegenstander</SectionLabel>
            <DisplayTitle asChild size="intro">
              <h1>{opponent.name}</h1>
            </DisplayTitle>
          </GoldgettersStack>

          <div className="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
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

                  <GoldgettersCard>
                    <GoldgettersCardContent spacing="compact">
                      {opponent.matches.length === 0 ? (
                        <BodyText size="base" tone="muted">
                          Er zijn nog geen gespeelde wedstrijden tegen{' '}
                          {opponent.name}.
                        </BodyText>
                      ) : (
                        <div
                          role="region"
                          aria-label={`Wedstrijden tegen ${opponent.name}`}
                          tabIndex={0}
                          className="overflow-x-auto rounded-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                        >
                          <Table containerClassName="overflow-visible">
                            <TableHeader>
                              <TableRow>
                                <TableHead scope="col">Datum</TableHead>
                                <TableHead scope="col">Zaal</TableHead>
                                <TableHead scope="col">Thuisploeg</TableHead>
                                <TableHead scope="col" className="text-center">
                                  Score
                                </TableHead>
                                <TableHead scope="col">Bezoekers</TableHead>
                              </TableRow>
                            </TableHeader>
                            <TableBody>
                              {opponent.matches.map((match) => {
                                const opponentHref = `/statistieken/tegenstanders/${encodeURIComponent(opponent.slug || opponent.id)}`;
                                const isHomeOpponent =
                                  match.homeTeamName === opponent.name;
                                const isAwayOpponent =
                                  match.awayTeamName === opponent.name;
                                return (
                                  <TableRow key={match.id}>
                                    <TableCell className="whitespace-nowrap">
                                      <MonoText>
                                        {formatMatchDate(match.date)}
                                      </MonoText>
                                    </TableCell>
                                    <TableCell>
                                      {match.venueName ?? '—'}
                                    </TableCell>
                                    <TableCell>
                                      {isHomeOpponent ? (
                                        <Link
                                          href={opponentHref}
                                          className="underline-offset-4 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                                        >
                                          {match.homeTeamName}
                                        </Link>
                                      ) : (
                                        match.homeTeamName
                                      )}
                                    </TableCell>
                                    <TableCell className="text-center whitespace-nowrap">
                                      <Link
                                        href={`/wedstrijden/${encodeURIComponent(match.id)}`}
                                        aria-label={`Wedstrijd ${match.homeTeamName} tegen ${match.awayTeamName}, ${match.homeScore}-${match.awayScore}`}
                                        className="font-semibold tabular-nums underline-offset-4 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                                      >
                                        {match.homeScore} – {match.awayScore}
                                      </Link>
                                    </TableCell>
                                    <TableCell>
                                      {isAwayOpponent ? (
                                        <Link
                                          href={opponentHref}
                                          className="underline-offset-4 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                                        >
                                          {match.awayTeamName}
                                        </Link>
                                      ) : (
                                        match.awayTeamName
                                      )}
                                    </TableCell>
                                  </TableRow>
                                );
                              })}
                            </TableBody>
                          </Table>
                        </div>
                      )}
                    </GoldgettersCardContent>
                  </GoldgettersCard>
                </GoldgettersStack>
              </section>
            </GoldgettersStack>

            <GoldgettersStack gap="lg">
              {opponent.logo ? (
                <GoldgettersCard>
                  <GoldgettersCardHeader>
                    <SectionLabel>Logo</SectionLabel>
                  </GoldgettersCardHeader>
                  <GoldgettersCardContent>
                    <MediaFrame
                      image={opponent.logo}
                      variant="square"
                      sizes="(max-width: 1024px) 100vw, 33vw"
                    />
                  </GoldgettersCardContent>
                </GoldgettersCard>
              ) : null}

              {opponent.website ? (
                <GoldgettersCard>
                  <GoldgettersCardHeader>
                    <SectionLabel>Ploeginformatie</SectionLabel>
                  </GoldgettersCardHeader>
                  <GoldgettersCardContent>
                    <BodyText size="base">
                      Website:{' '}
                      <a
                        href={opponent.website}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="break-words underline underline-offset-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                      >
                        {opponent.website.replace(/^https?:\/\//, '')}
                      </a>
                    </BodyText>
                  </GoldgettersCardContent>
                </GoldgettersCard>
              ) : null}

              <GoldgettersCard variant="warm">
                <GoldgettersCardHeader>
                  <SectionLabel>Ploegstatistieken</SectionLabel>
                  <BodyText size="base" tone="muted">
                    Overzicht van de prestaties van ZVC Goldgetters tegen{' '}
                    {opponent.name}.
                  </BodyText>
                </GoldgettersCardHeader>
                <GoldgettersCardContent>
                  <dl className="divide-y divide-brand-border">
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
          </div>
        </GoldgettersStack>
      </GoldgettersContainer>
    </GoldgettersStage>
  );
}
