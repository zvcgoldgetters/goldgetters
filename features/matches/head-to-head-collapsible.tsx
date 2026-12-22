'use client';

import { useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { MatchResultBadge } from '@/components/goldgetters/design/badge';
import {
  BodyText,
  InlineActionLink,
  MonoText,
} from '@/components/goldgetters/design/typography';
import {
  GoldgettersCenteredRow,
  GoldgettersResultCell,
} from '@/components/goldgetters/layout/toolbar';
import { Button } from '@/components/ui/button';
import { Collapsible, CollapsibleTrigger } from '@/components/ui/collapsible';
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
import { computeOutcome } from './matches-list-utils';

const INITIAL_VISIBLE_COUNT = 5;

export function HeadToHeadTable({
  matches,
}: {
  matches: PublicMatchSummary[];
}) {
  const [open, setOpen] = useState(false);
  const hasMore = matches.length > INITIAL_VISIBLE_COUNT;
  const visibleMatches = open
    ? matches
    : matches.slice(0, INITIAL_VISIBLE_COUNT);

  const table = (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Datum</TableHead>
          <TableHead>Zaal</TableHead>
          <TableHead>Affiche</TableHead>
          <TableHead>
            <GoldgettersResultCell>Uitslag</GoldgettersResultCell>
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {visibleMatches.map((item) => {
          const itemOutcome = computeOutcome(item);
          const itemDate =
            formatDate(item.date, {
              dateStyle: 'short',
            }) ?? item.date;
          return (
            <TableRow key={item.id}>
              <TableCell>
                <MonoText>{itemDate}</MonoText>
              </TableCell>
              <TableCell>
                <BodyText size="detail" tone="muted">
                  {item.venueName ?? '—'}
                </BodyText>
              </TableCell>
              <TableCell>
                <InlineActionLink href={`/wedstrijden/${item.id}`}>
                  {item.homeTeamName ?? 'Thuis'} – {item.awayTeamName ?? 'Uit'}
                </InlineActionLink>
              </TableCell>
              <TableCell>
                <GoldgettersResultCell>
                  <MonoText>
                    {item.homeScore} – {item.awayScore}
                  </MonoText>
                  {itemOutcome ? (
                    <MatchResultBadge outcome={itemOutcome} />
                  ) : null}
                </GoldgettersResultCell>
              </TableCell>
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );

  if (!hasMore) {
    return table;
  }

  return (
    <Collapsible open={open} onOpenChange={setOpen}>
      {table}
      <GoldgettersCenteredRow>
        <CollapsibleTrigger asChild>
          <Button variant="ghost" size="sm">
            {open ? (
              <>
                Toon minder
                <ChevronUp size={16} aria-hidden="true" />
              </>
            ) : (
              <>
                Toon alle {matches.length} confrontaties
                <ChevronDown size={16} aria-hidden="true" />
              </>
            )}
          </Button>
        </CollapsibleTrigger>
      </GoldgettersCenteredRow>
    </Collapsible>
  );
}
