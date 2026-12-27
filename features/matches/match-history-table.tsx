import { MatchResultBadge } from '@/components/goldgetters/design/badge';
import {
  CompactTableFrame,
  MatchHistoryCell,
  MatchHistoryDate,
  MatchHistoryHead,
  MatchHistoryHeaderRow,
  MatchHistoryMatchLink,
  MatchHistoryMeta,
  MatchHistoryMetaSeparator,
  MatchHistoryResultGroup,
  MatchHistoryRow,
  MatchHistoryScore,
  MatchHistoryScoreLink,
  MatchHistoryTeamLink,
  MatchHistoryTeams,
  MatchHistoryTeamSeparator,
  MatchHistoryTeamText,
} from '@/components/goldgetters/design/data-table';
import { Table, TableBody, TableHeader } from '@/components/ui/table';
import { formatDate } from '@/lib/date-formatting';
import type { PublicMatchSummary } from './data';
import { isGoldgettersTeam, type computeOutcome } from './matches-list-utils';

type MatchHistoryRowData = Pick<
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
  const isGoldgetters = href === '/team' || isGoldgettersTeam(name);
  return href ? (
    <MatchHistoryTeamLink href={href} isGoldgetters={isGoldgetters}>
      {name}
    </MatchHistoryTeamLink>
  ) : (
    <MatchHistoryTeamText isGoldgetters={isGoldgetters}>
      {name}
    </MatchHistoryTeamText>
  );
}

export function MatchHistoryTable({
  matches,
  label,
}: {
  matches: readonly MatchHistoryRowData[];
  label: string;
}) {
  return (
    <CompactTableFrame>
      <Table aria-label={label}>
        <TableHeader>
          <MatchHistoryHeaderRow>
            <MatchHistoryHead>Wedstrijd</MatchHistoryHead>
            <MatchHistoryHead align="right">Uitslag</MatchHistoryHead>
          </MatchHistoryHeaderRow>
        </TableHeader>
        <TableBody>
          {matches.map((match) => {
            const home = match.homeTeamName ?? 'Thuis';
            const away = match.awayTeamName ?? 'Uit';
            const matchHref = `/wedstrijden/${encodeURIComponent(match.id)}`;
            const homeTeamHref = match.homeTeamName
              ? match.homeTeamHref
              : undefined;
            const awayTeamHref = match.awayTeamName
              ? match.awayTeamHref
              : undefined;
            const linkScore = Boolean(
              homeTeamHref ||
              awayTeamHref ||
              !match.homeTeamName ||
              !match.awayTeamName,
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
              <MatchHistoryRow key={match.id}>
                <MatchHistoryCell>
                  <MatchHistoryTeams>
                    {linkScore ? (
                      <>
                        <TeamName name={home} href={homeTeamHref} />
                        <MatchHistoryTeamSeparator />
                        <TeamName name={away} href={awayTeamHref} />
                      </>
                    ) : (
                      <MatchHistoryMatchLink href={matchHref}>
                        <TeamName name={home} />
                        <MatchHistoryTeamSeparator />
                        <TeamName name={away} />
                      </MatchHistoryMatchLink>
                    )}
                  </MatchHistoryTeams>
                  <MatchHistoryMeta>
                    <MatchHistoryDate dateTime={match.date}>
                      {date}
                    </MatchHistoryDate>
                    {match.venueName ? (
                      <>
                        <MatchHistoryMetaSeparator />
                        <span>{match.venueName}</span>
                      </>
                    ) : null}
                  </MatchHistoryMeta>
                </MatchHistoryCell>
                <MatchHistoryCell align="right">
                  <MatchHistoryResultGroup>
                    {linkScore ? (
                      <MatchHistoryScoreLink
                        href={matchHref}
                        ariaLabel={`Wedstrijd ${home} tegen ${away}, ${score.replace(' – ', '-')}`}
                      >
                        {score}
                      </MatchHistoryScoreLink>
                    ) : (
                      <MatchHistoryScore>{score}</MatchHistoryScore>
                    )}
                    {match.outcome ? (
                      <MatchResultBadge outcome={match.outcome} />
                    ) : null}
                  </MatchHistoryResultGroup>
                </MatchHistoryCell>
              </MatchHistoryRow>
            );
          })}
        </TableBody>
      </Table>
    </CompactTableFrame>
  );
}
