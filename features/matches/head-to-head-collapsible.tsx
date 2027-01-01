'use client';

import { useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { GoldgettersCenteredRow } from '@/components/goldgetters/layout/toolbar';
import { GoldgettersButton } from '@/components/goldgetters/design/button';
import { Collapsible, CollapsibleTrigger } from '@/components/ui/collapsible';
import { buildPublicTeamHref } from '@/lib/statistics';
import type { PublicMatchSummary } from './data';
import { computeOutcome } from './matches-list-utils';
import { MatchHistoryTable } from './match-history-table';

const INITIAL_VISIBLE_COUNT = 5;

function resolveHeadToHeadTeamHref({
  name,
  id,
  slug,
  fallbackOpponentHref,
  normalizedOpponentName,
}: {
  name: string | null;
  id?: string | null;
  slug?: string | null;
  fallbackOpponentHref?: string | null;
  normalizedOpponentName: string;
}): string | undefined {
  if (!name?.trim()) {
    return undefined;
  }
  const teamHref = buildPublicTeamHref({ name, id, slug });
  const isKnownOpponent = name.trim().toLowerCase() === normalizedOpponentName;
  return (
    teamHref ??
    (isKnownOpponent ? (fallbackOpponentHref ?? undefined) : undefined)
  );
}

export function HeadToHeadTable({
  matches,
  opponentName,
  opponentHref,
}: {
  matches: PublicMatchSummary[];
  opponentName: string;
  opponentHref?: string | null;
}) {
  const [open, setOpen] = useState(false);
  const hasMore = matches.length > INITIAL_VISIBLE_COUNT;
  const visibleMatches = open
    ? matches
    : matches.slice(0, INITIAL_VISIBLE_COUNT);

  const normalizedOpponentName = opponentName.trim().toLowerCase();
  const table = (
    <MatchHistoryTable
      label="Onderlinge uitslagen"
      matches={visibleMatches.map((match) => ({
        ...match,
        outcome: computeOutcome(match),
        homeTeamHref: resolveHeadToHeadTeamHref({
          name: match.homeTeamName,
          id: match.homeTeamId,
          slug: match.homeTeamSlug,
          fallbackOpponentHref: opponentHref,
          normalizedOpponentName,
        }),
        awayTeamHref: resolveHeadToHeadTeamHref({
          name: match.awayTeamName,
          id: match.awayTeamId,
          slug: match.awayTeamSlug,
          fallbackOpponentHref: opponentHref,
          normalizedOpponentName,
        }),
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
          <GoldgettersButton tone="secondary" size="sm">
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
          </GoldgettersButton>
        </CollapsibleTrigger>
      </GoldgettersCenteredRow>
    </Collapsible>
  );
}
