'use client';

import { useRouter } from 'next/navigation';
import { useCallback, useEffect } from 'react';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import type { PublicSeasonOption } from './data';

const ALL_SEASONS_VALUE = 'all';

export function buildStatisticsSeasonHref(seasonId: string | null): string {
  if (seasonId === null) {
    return `/statistieken/${ALL_SEASONS_VALUE}`;
  }
  return `/statistieken/${encodeURIComponent(seasonId)}`;
}

export function SeasonSelect({
  seasons,
  selectedSeasonId,
  onSeasonChange,
  disabled = false,
  includeUnassigned = false,
}: {
  seasons: readonly PublicSeasonOption[];
  selectedSeasonId: string | null;
  onSeasonChange?: (nextSeasonId: string | null) => void;
  disabled?: boolean;
  includeUnassigned?: boolean;
}) {
  const router = useRouter();
  const prefetchAllSeasons = useCallback(() => {
    if (selectedSeasonId !== null) {
      router.prefetch(buildStatisticsSeasonHref(null));
    }
    seasons.forEach((season) => {
      const id = String(season.id);
      if (id !== selectedSeasonId) {
        router.prefetch(buildStatisticsSeasonHref(id));
      }
    });
  }, [router, seasons, selectedSeasonId]);

  useEffect(() => {
    prefetchAllSeasons();
  }, [prefetchAllSeasons]);

  const handleSeasonChange = (nextSeasonId: string | null) => {
    if (onSeasonChange) {
      onSeasonChange(nextSeasonId);
      return;
    }
    router.push(buildStatisticsSeasonHref(nextSeasonId));
  };

  return (
    <SeasonSelectControl
      seasons={seasons}
      selectedSeasonId={selectedSeasonId}
      onSeasonChange={handleSeasonChange}
      disabled={disabled}
      includeUnassigned={includeUnassigned}
      onPrefetch={prefetchAllSeasons}
    />
  );
}

export function SeasonSelectControl({
  seasons,
  selectedSeasonId,
  onSeasonChange,
  disabled = false,
  includeUnassigned = false,
  onPrefetch,
}: {
  seasons: readonly PublicSeasonOption[];
  selectedSeasonId: string | null;
  onSeasonChange: (nextSeasonId: string | null) => void;
  disabled?: boolean;
  includeUnassigned?: boolean;
  onPrefetch?: () => void;
}) {
  const handleValueChange = (nextValue: string) => {
    onSeasonChange(nextValue === ALL_SEASONS_VALUE ? null : nextValue);
  };

  return (
    <Select
      value={selectedSeasonId ?? ALL_SEASONS_VALUE}
      onValueChange={handleValueChange}
      onOpenChange={(open) => {
        if (open) {
          onPrefetch?.();
        }
      }}
      disabled={disabled}
    >
      <SelectTrigger
        aria-label="Kies seizoen"
        className="w-full sm:w-auto"
        onPointerEnter={onPrefetch}
        onFocus={onPrefetch}
      >
        <SelectValue placeholder="Kies seizoen" />
      </SelectTrigger>
      <SelectContent position="popper">
        <SelectItem value={ALL_SEASONS_VALUE}>Alle seizoenen</SelectItem>
        {includeUnassigned ? (
          <SelectItem value="unknown">Zonder seizoen</SelectItem>
        ) : null}
        {seasons.map((season) => (
          <SelectItem key={String(season.id)} value={String(season.id)}>
            Seizoen {season.name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
