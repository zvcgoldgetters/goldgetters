'use client';

import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState, type Ref } from 'react';
import { GoldgettersSelectTrigger } from '@/components/goldgetters/design/select-trigger';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectValue,
} from '@/components/ui/select';
import type { PublicSeasonOption } from './data';
import { writeRef } from './season-transition-context';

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
  busy = false,
  includeUnassigned = false,
  triggerRef,
}: {
  seasons: readonly PublicSeasonOption[];
  selectedSeasonId: string | null;
  onSeasonChange?: (nextSeasonId: string | null) => void;
  disabled?: boolean;
  busy?: boolean;
  includeUnassigned?: boolean;
  triggerRef?: Ref<HTMLButtonElement>;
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
      onReselectCurrent={onSeasonChange}
      disabled={disabled}
      busy={busy}
      includeUnassigned={includeUnassigned}
      triggerRef={triggerRef}
      onPrefetch={prefetchAllSeasons}
    />
  );
}

export function SeasonSelectControl({
  seasons,
  selectedSeasonId,
  onSeasonChange,
  onReselectCurrent,
  disabled = false,
  busy = false,
  includeUnassigned = false,
  triggerRef,
  onPrefetch,
}: {
  seasons: readonly PublicSeasonOption[];
  selectedSeasonId: string | null;
  onSeasonChange: (nextSeasonId: string | null) => void;
  onReselectCurrent?: (currentSeasonId: string | null) => void;
  disabled?: boolean;
  busy?: boolean;
  includeUnassigned?: boolean;
  triggerRef?: Ref<HTMLButtonElement>;
  onPrefetch?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const reselectAttempt = useRef(false);
  const currentValue = selectedSeasonId ?? ALL_SEASONS_VALUE;
  const handleValueChange = (nextValue: string) => {
    onSeasonChange(nextValue === ALL_SEASONS_VALUE ? null : nextValue);
  };
  const handleOpenChange = (nextOpen: boolean) => {
    setOpen(nextOpen);
    if (nextOpen) {
      onPrefetch?.();
    } else if (reselectAttempt.current) {
      writeRef(reselectAttempt, false);
      onReselectCurrent?.(selectedSeasonId);
    }
  };

  // Radix skips onValueChange for the applied option. A real activation closes
  // the listbox in the same event, while Space during typeahead keeps it open.
  const getReselectProps = (itemValue: string) => {
    if (!onReselectCurrent || itemValue !== currentValue) {
      return {};
    }
    const markReselectAttempt = () => {
      writeRef(reselectAttempt, true);
      queueMicrotask(() => {
        writeRef(reselectAttempt, false);
      });
    };
    return {
      onClick: markReselectAttempt,
      onPointerUp: (event: { button: number }) => {
        if (event.button === 0) {
          markReselectAttempt();
        }
      },
      onKeyDown: (event: { key: string }) => {
        if (event.key === 'Enter' || event.key === ' ') {
          markReselectAttempt();
        }
      },
    };
  };

  return (
    <Select
      value={currentValue}
      onValueChange={handleValueChange}
      open={open}
      onOpenChange={handleOpenChange}
      disabled={disabled}
    >
      <GoldgettersSelectTrigger
        ref={triggerRef}
        aria-label="Kies seizoen"
        aria-busy={busy || undefined}
        className="w-full sm:w-auto"
        onPointerEnter={onPrefetch}
        onFocus={onPrefetch}
      >
        <SelectValue placeholder="Kies seizoen" />
      </GoldgettersSelectTrigger>
      <SelectContent position="popper">
        <SelectItem
          value={ALL_SEASONS_VALUE}
          {...getReselectProps(ALL_SEASONS_VALUE)}
        >
          Alle seizoenen
        </SelectItem>
        {includeUnassigned ? (
          <SelectItem value="unknown">Zonder seizoen</SelectItem>
        ) : null}
        {seasons.map((season) => {
          const itemValue = String(season.id);
          return (
            <SelectItem
              key={itemValue}
              value={itemValue}
              {...getReselectProps(itemValue)}
            >
              Seizoen {season.name}
            </SelectItem>
          );
        })}
      </SelectContent>
    </Select>
  );
}
