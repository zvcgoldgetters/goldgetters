import { MatchResultBadge } from '@/components/goldgetters/design/badge';
import {
  CompactTableFrame,
  MatchHistoryCell,
  MatchHistoryDate,
  MatchHistoryHead,
  MatchHistoryHeaderRow,
  MatchHistoryMeta,
  MatchHistoryMetaSeparator,
  MatchHistoryRow,
  MatchHistoryRowContent,
  MatchHistoryRowLink,
  MatchHistoryResultGroup,
  MatchHistoryScore,
  MatchHistoryTeams,
  MatchHistoryTeamSeparator,
  MatchHistoryTeamText,
} from '@/components/goldgetters/design/data-table';
import { Table, TableBody, TableHeader } from '@/components/ui/table';
import { formatDate } from '@/lib/date-formatting';
import type { PublicMatchSummary } from './data';
import { isGoldgettersTeam } from '@/lib/matches';
import type { computeOutcome } from './matches-list-utils';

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
};

function TeamName({ name }: { name: string }) {
  const isGoldgetters = isGoldgettersTeam(name);
  return (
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
          </MatchHistoryHeaderRow>
        </TableHeader>
        <TableBody>
          {matches.map((match) => {
            const home = match.homeTeamName ?? 'Thuis';
            const away = match.awayTeamName ?? 'Uit';
            const matchHref = `/wedstrijden/${encodeURIComponent(match.id)}`;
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
                  <MatchHistoryRowLink
                    href={matchHref}
                    ariaLabel={`Wedstrijd ${home} tegen ${away}, ${score.replace(' – ', '-')}, ${date}`}
                  >
                    <MatchHistoryRowContent>
                      <MatchHistoryTeams>
                        <TeamName name={home} />
                        <MatchHistoryTeamSeparator />
                        <TeamName name={away} />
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
                    </MatchHistoryRowContent>
                    <MatchHistoryResultGroup>
                      <MatchHistoryScore>{score}</MatchHistoryScore>
                      {match.outcome ? (
                        <MatchResultBadge outcome={match.outcome} />
                      ) : null}
                    </MatchHistoryResultGroup>
                  </MatchHistoryRowLink>
                </MatchHistoryCell>
              </MatchHistoryRow>
            );
          })}
        </TableBody>
      </Table>
    </CompactTableFrame>
  );
}
