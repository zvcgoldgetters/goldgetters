'use client';

import { useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { GoldgettersCenteredRow } from '@/components/goldgetters/layout/toolbar';
import { Button } from '@/components/ui/button';
import { Collapsible, CollapsibleTrigger } from '@/components/ui/collapsible';
import type { PublicMatchSummary } from './data';
import { computeOutcome } from './matches-list-utils';
import { MatchHistoryTable } from './match-history-table';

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
    <MatchHistoryTable
      label="Onderlinge uitslagen"
      matches={visibleMatches.map((match) => ({
        ...match,
        outcome: computeOutcome(match),
      }))}
    />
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
