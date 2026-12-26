import Link from 'next/link';
import { MatchResultBadge } from '@/components/goldgetters/design/badge';
import {
  BodyText,
  EditorialLink,
  InlineActionLink,
  MonoText,
} from '@/components/goldgetters/design/typography';
import { GoldgettersResultCell } from '@/components/goldgetters/layout/toolbar';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { formatDate } from '@/lib/date-formatting';
import type { PublicMatchSummary } from './data';
import type { computeOutcome } from './matches-list-utils';

type MatchHistoryRow = Pick<
  PublicMatchSummary,
  | 'id'
  | 'venueName'
  | 'homeTeamName'
  | 'awayTeamName'
  | 'homeScore'
  | 'awayScore'
> & {
  date: string | null;
  outcome: ReturnType<typeof computeOutcome>;
  homeTeamHref?: string;
  awayTeamHref?: string;
};

function TeamName({ name, href }: { name: string; href?: string }) {
  return href ? (
    <EditorialLink asChild>
      <Link href={href}>{name}</Link>
    </EditorialLink>
  ) : (
    name
  );
}

export function MatchHistoryTable({
  matches,
  label,
}: {
  matches: readonly MatchHistoryRow[];
  label: string;
}) {
  return (
    <Table aria-label={label}>
      <TableHeader>
        <TableRow>
          <TableHead scope="col">Wedstrijd</TableHead>
          <TableHead scope="col">
            <GoldgettersResultCell>Uitslag</GoldgettersResultCell>
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {matches.map((match) => {
          const home = match.homeTeamName ?? 'Thuis';
          const away = match.awayTeamName ?? 'Uit';
          const matchHref = `/wedstrijden/${encodeURIComponent(match.id)}`;
          const hasTeamLinks = Boolean(
            match.homeTeamHref || match.awayTeamHref,
          );
          const date =
            formatDate(match.date, { dateStyle: 'short' }) ??
            match.date ??
            'Datum onbekend';
          const score =
            match.homeScore === null || match.awayScore === null
              ? '—'
              : `${match.homeScore} – ${match.awayScore}`;

          return (
            <TableRow key={match.id}>
              <TableCell className="wrap-anywhere whitespace-normal">
                {hasTeamLinks ? (
                  <>
                    <TeamName name={home} href={match.homeTeamHref} />
                    {' – '}
                    <TeamName name={away} href={match.awayTeamHref} />
                  </>
                ) : (
                  <InlineActionLink href={matchHref}>
                    {home} – {away}
                  </InlineActionLink>
                )}
                <BodyText size="detail" tone="muted">
                  <MonoText>{date}</MonoText>
                  {match.venueName ? ` · ${match.venueName}` : ''}
                </BodyText>
              </TableCell>
              <TableCell>
                <GoldgettersResultCell>
                  {hasTeamLinks ? (
                    <EditorialLink asChild>
                      <Link
                        href={matchHref}
                        aria-label={`Wedstrijd ${home} tegen ${away}, ${score.replace(' – ', '-')}`}
                      >
                        <MonoText>{score}</MonoText>
                      </Link>
                    </EditorialLink>
                  ) : (
                    <MonoText>{score}</MonoText>
                  )}
                  {match.outcome ? (
                    <MatchResultBadge outcome={match.outcome} />
                  ) : null}
                </GoldgettersResultCell>
              </TableCell>
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
}
