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
import type { MatchStatus, PublicMatchSummary } from './data';

const STATUS_LABELS: Record<MatchStatus, string> = {
  scheduled: 'Gepland',
  played: 'Gespeeld',
  postponed: 'Uitgesteld',
  cancelled: 'Geannuleerd',
};

const STATUS_BADGE_VARIANTS: Record<
  MatchStatus,
  'default' | 'secondary' | 'outline' | 'destructive'
> = {
  scheduled: 'secondary',
  played: 'default',
  postponed: 'outline',
  cancelled: 'destructive',
};

export function formatMatchDate(isoDate: string): string {
  const parsed = new Date(isoDate);
  if (Number.isNaN(parsed.getTime())) {
    return isoDate;
  }
  return new Intl.DateTimeFormat('nl-BE', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Europe/Brussels',
  }).format(parsed);
}

export function formatMatchTeams(match: PublicMatchSummary): string {
  if (match.homeTeamName && match.awayTeamName) {
    return `${match.homeTeamName} - ${match.awayTeamName}`;
  }
  return match.title;
}

type MatchGroupProps = {
  headingId: string;
  title: string;
  emptyMessage: string;
  matches: PublicMatchSummary[];
};

function MatchGroup({
  headingId,
  title,
  emptyMessage,
  matches,
}: MatchGroupProps) {
  return (
    <section aria-labelledby={headingId}>
      <GoldgettersStack gap="md">
        <GoldgettersGrid columns="trailingAuto" align="center" gap="md">
          <DisplayTitle asChild size="panel">
            <h2 id={headingId}>{title}</h2>
          </DisplayTitle>
          <Badge variant="outline">{matches.length}</Badge>
        </GoldgettersGrid>

        {matches.length === 0 ? (
          <BodyText size="base" tone="muted">
            {emptyMessage}
          </BodyText>
        ) : (
          <GoldgettersGrid columns="two" gap="md">
            {matches.map((match) => {
              const hasScore =
                match.homeScore !== null && match.awayScore !== null;

              return (
                <Link key={String(match.id)} href={`/wedstrijden/${match.id}`}>
                  <GoldgettersCard>
                    <GoldgettersCardHeader>
                      <GoldgettersGrid
                        columns="trailingAuto"
                        align="center"
                        gap="sm"
                      >
                        <Badge variant={STATUS_BADGE_VARIANTS[match.status]}>
                          {STATUS_LABELS[match.status]}
                        </Badge>
                        <BodyText size="base" tone="muted">
                          {formatMatchDate(match.date)}
                        </BodyText>
                      </GoldgettersGrid>
                      <DisplayTitle asChild size="detail">
                        <h3>{formatMatchTeams(match)}</h3>
                      </DisplayTitle>
                    </GoldgettersCardHeader>
                    <GoldgettersCardContent spacing="compact">
                      <GoldgettersGrid
                        columns="trailingAuto"
                        align="center"
                        gap="sm"
                      >
                        <BodyText size="base" tone="muted">
                          {[match.seasonName, match.leagueName, match.venueName]
                            .filter((item): item is string => item !== null)
                            .join(' • ') || match.title}
                        </BodyText>
                        {hasScore ? (
                          <Badge variant="secondary">
                            {match.homeScore} - {match.awayScore}
                          </Badge>
                        ) : null}
                      </GoldgettersGrid>
                    </GoldgettersCardContent>
                  </GoldgettersCard>
                </Link>
              );
            })}
          </GoldgettersGrid>
        )}
      </GoldgettersStack>
    </section>
  );
}

export function MatchesIntro() {
  return (
    <GoldgettersStack gap="md">
      <SectionLabel>Kalender &amp; Uitslagen</SectionLabel>
      <DisplayTitle asChild size="intro">
        <h1>Wedstrijden</h1>
      </DisplayTitle>
      <BodyText>
        Bekijk de komende wedstrijden en uitslagen van ZVC Goldgetters.
      </BodyText>
    </GoldgettersStack>
  );
}

export function MatchesContent({ matches }: { matches: PublicMatchSummary[] }) {
  const upcomingMatches = matches
    .filter(
      (match) => match.status === 'scheduled' || match.status === 'postponed',
    )
    .toSorted((first, second) => first.date.localeCompare(second.date));

  const pastMatches = matches
    .filter(
      (match) => match.status === 'played' || match.status === 'cancelled',
    )
    .toSorted((first, second) => second.date.localeCompare(first.date));

  return (
    <>
      <Separator />

      {matches.length === 0 ? (
        <BodyText size="base" tone="muted">
          Er zijn momenteel geen wedstrijden beschikbaar.
        </BodyText>
      ) : (
        <GoldgettersStack gap="lg">
          <MatchGroup
            headingId="upcoming-matches"
            title="Komende wedstrijden"
            emptyMessage="Geen komende wedstrijden gepland."
            matches={upcomingMatches}
          />
          <Separator />
          <MatchGroup
            headingId="past-matches"
            title="Uitslagen en overige"
            emptyMessage="Nog geen gespeelde wedstrijden beschikbaar."
            matches={pastMatches}
          />
        </GoldgettersStack>
      )}
    </>
  );
}

export function MatchesList({ matches }: { matches: PublicMatchSummary[] }) {
  return (
    <GoldgettersStage variant="spotlight">
      <GoldgettersContainer spacing="md">
        <GoldgettersStack gap="lg">
          <MatchesIntro />
          <MatchesContent matches={matches} />
        </GoldgettersStack>
      </GoldgettersContainer>
    </GoldgettersStage>
  );
}
