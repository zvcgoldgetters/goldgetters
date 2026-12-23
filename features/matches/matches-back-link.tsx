'use client';

import Link from 'next/link';
import { useSyncExternalStore } from 'react';

const subscribeNoop = () => () => {};

/**
 * Preserves the caller's `?seizoen=...` list filter when returning to
 * `/wedstrijden`, falling back to the match's own season for direct visits.
 */
export function MatchesBackLink({ fallbackHref }: { fallbackHref: string }) {
  const search = useSyncExternalStore(
    subscribeNoop,
    () => window.location.search,
    () => '',
  );
  const requestedSeason = new URLSearchParams(search).get('seizoen');
  const href = requestedSeason
    ? `/wedstrijden?seizoen=${encodeURIComponent(requestedSeason)}`
    : fallbackHref;

  return <Link href={href}>Wedstrijden</Link>;
}
