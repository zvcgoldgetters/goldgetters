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
}: {
  seasons: readonly PublicSeasonOption[];
  selectedSeasonId: string | null;
  onSeasonChange?: (nextSeasonId: string | null) => void;
  disabled?: boolean;
}) {
  const router = useRouter();
  const value = selectedSeasonId ?? ALL_SEASONS_VALUE;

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

  const handleValueChange = (nextValue: string) => {
    const nextSeasonId = nextValue === ALL_SEASONS_VALUE ? null : nextValue;
    if (onSeasonChange) {
      onSeasonChange(nextSeasonId);
      return;
    }

    router.push(buildStatisticsSeasonHref(nextSeasonId));
  };

  const handleOpenChange = (open: boolean) => {
    if (open) {
      prefetchAllSeasons();
    }
  };

  return (
    <Select
      value={value}
      onValueChange={handleValueChange}
      onOpenChange={handleOpenChange}
      disabled={disabled}
    >
      <SelectTrigger
        aria-label="Kies seizoen"
        className="w-full sm:w-auto"
        onPointerEnter={prefetchAllSeasons}
        onFocus={prefetchAllSeasons}
      >
        <SelectValue placeholder="Kies seizoen" />
      </SelectTrigger>
      <SelectContent position="popper">
        <SelectItem value={ALL_SEASONS_VALUE}>Alle seizoenen</SelectItem>
        {seasons.map((season) => (
          <SelectItem key={String(season.id)} value={String(season.id)}>
            Seizoen {season.name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
