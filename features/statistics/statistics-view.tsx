'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useTransition,
  type ReactNode,
} from 'react';
import {
  GoldgettersCard,
  GoldgettersCardContent,
  GoldgettersCardHeader,
} from '@/components/goldgetters/design/card';
import { FilterButtonGroup } from '@/components/goldgetters/design/filter-tabs';
import { GoldgettersContainer } from '@/components/goldgetters/layout/container';
import { GoldgettersGrid } from '@/components/goldgetters/layout/grid';
import { GoldgettersStack } from '@/components/goldgetters/layout/stack';
import { GoldgettersStage } from '@/components/goldgetters/layout/stage';
import {
  GoldgettersAnchorNav,
  GoldgettersToolbar,
  GoldgettersToolbarGroup,
} from '@/components/goldgetters/layout/toolbar';
import {
  StatisticsGoalBalance,
  StatisticsMinuteDistribution,
  StatisticsOutcomeBreakdown,
} from './statistics-charts';
import {
  BodyText,
  DisplayTitle,
  SectionLabel,
} from '@/components/goldgetters/design/typography';
import { Button } from '@/components/ui/button';
import type {
  PublicOpponentStatsRow,
  PublicSeasonOption,
  PublicStatisticsData,
} from './data';
import { OpponentsTable } from './opponents-table';
import { ScorersTable } from './scorers-table';
import { buildStatisticsSeasonHref, SeasonSelect } from './season-select';
import {
  LOADING_STATUS_DELAY_MS,
  useStatisticsTransition,
  writeRef,
  type PendingSeasonLoading,
} from './season-transition-context';
import { VenuesTable } from './venues-table';

export function StatisticsIntro() {
  return (
    <GoldgettersStack gap="md">
      <DisplayTitle asChild size="intro">
        <h1>Statistieken</h1>
      </DisplayTitle>
      <BodyText>
        Doelpunten, assists, kaarten en gespeelde wedstrijden van ZVC
        Goldgetters — opgesplitst in competitie en vriendschappelijke
        wedstrijden.
      </BodyText>
    </GoldgettersStack>
  );
}

type MatchCategory = 'competition' | 'friendly';

function getSeasonName(
  seasons: readonly PublicSeasonOption[],
  seasonId: string | null,
): string | null {
  if (seasonId === null) {
    return null;
  }
  return seasons.find((season) => String(season.id) === seasonId)?.name ?? null;
}

function formatSeasonStatus(
  seasons: readonly PublicSeasonOption[],
  seasonId: string | null,
  isLoading: boolean,
): string {
  const name = getSeasonName(seasons, seasonId);
  if (isLoading) {
    return name ? `${name} laden…` : 'Alle seizoenen laden…';
  }
  return name
    ? `Statistieken voor ${name}`
    : 'Statistieken voor alle seizoenen';
}

function useFallbackSeasonLoading(isPending: boolean) {
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingSeasonRef = useRef<string | null | undefined>(undefined);
  const [pending, setPending] = useState<PendingSeasonLoading | null>(null);
  const [prevIsPending, setPrevIsPending] = useState(isPending);

  if (prevIsPending !== isPending) {
    setPrevIsPending(isPending);
    if (!isPending && pending !== null) {
      setPending(null);
    }
  }

  const resetTimer = useCallback(() => {
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
      writeRef(timerRef, null);
    }
    writeRef(pendingSeasonRef, undefined);
  }, []);

  const clear = useCallback(() => {
    resetTimer();
    setPending((prev) => (prev === null ? prev : null));
  }, [resetTimer]);

  const begin = useCallback(
    (seasonId: string | null, loadingText: string) => {
      const alreadyVisible = pending !== null;
      resetTimer();
      writeRef(pendingSeasonRef, seasonId);
      if (alreadyVisible) {
        setPending({ seasonId, loadingText });
        return;
      }
      const timerId = setTimeout(() => {
        writeRef(timerRef, null);
        if (pendingSeasonRef.current !== seasonId) {
          return;
        }
        setPending({ seasonId, loadingText });
      }, LOADING_STATUS_DELAY_MS);
      writeRef(timerRef, timerId);
    },
    [pending, resetTimer],
  );

  const getPendingSeasonId = useCallback(() => pendingSeasonRef.current, []);

  useEffect(() => resetTimer, [resetTimer]);

  return { pending, getPendingSeasonId, begin, clear, resetTimer };
}

export function StatisticsContent({
  data,
  opponents,
}: {
  data: PublicStatisticsData;
  opponents?: readonly PublicOpponentStatsRow[];
}) {
  const router = useRouter();
  const transition = useStatisticsTransition();
  const seasonTriggerRef = useRef<HTMLButtonElement | null>(null);
  const [isPending, startTransition] = useTransition();
  const fallback = useFallbackSeasonLoading(isPending);
  const [category, setCategory] = useState<MatchCategory>('competition');
  const hasStats = data.matchCount > 0 || data.players.length > 0;
  const activePending = transition
    ? transition.pendingLoading
    : fallback.pending;
  const showSeasonLoading =
    isPending &&
    activePending !== null &&
    activePending.seasonId !== data.selectedSeasonId;
  const settledSeasonStatusText = formatSeasonStatus(
    data.seasons,
    data.selectedSeasonId,
    false,
  );
  const seasonStatusText = showSeasonLoading
    ? activePending.loadingText
    : settledSeasonStatusText;
  const showSections = hasStats;
  const showOpponents =
    data.selectedSeasonId === null && opponents !== undefined;
  const activePlayers = data.playersByCategory[category];
  const activeResults = data.results[category];
  const activeGoalMinutes = data.goalMinutesByCategory[category];
  const activeVenues = data.venuesByCategory[category];
  const categoryLabel =
    category === 'competition' ? 'Competitie' : 'Vriendschappelijk';
  const showMinuteSection = activeGoalMinutes.length > 0;

  const { resetTimer: resetFallbackTimer } = fallback;

  useEffect(() => {
    if (!isPending) {
      if (transition) {
        transition.completeTransition(
          settledSeasonStatusText,
          seasonTriggerRef.current,
        );
      } else {
        resetFallbackTimer();
      }
    }
  }, [isPending, resetFallbackTimer, settledSeasonStatusText, transition]);

  const handleSeasonChange = (nextSeasonId: string | null) => {
    const pendingSeasonId = transition
      ? transition.getPendingSeasonId()
      : fallback.getPendingSeasonId();
    const currentTargetId =
      pendingSeasonId !== undefined ? pendingSeasonId : data.selectedSeasonId;
    if (nextSeasonId === currentTargetId) {
      return;
    }

    if (nextSeasonId === data.selectedSeasonId) {
      // Cancel an in-flight switch back to the displayed season without announcing "<current> laden…".
      if (transition) {
        transition.completeTransition(
          settledSeasonStatusText,
          seasonTriggerRef.current,
        );
      } else {
        fallback.clear();
      }
    } else {
      const loadingText = formatSeasonStatus(data.seasons, nextSeasonId, true);
      if (transition) {
        transition.beginTransition(
          nextSeasonId,
          loadingText,
          seasonTriggerRef.current,
        );
      } else {
        fallback.begin(nextSeasonId, loadingText);
      }
    }

    startTransition(() => {
      router.push(buildStatisticsSeasonHref(nextSeasonId), { scroll: false });
    });
  };

  return (
    <GoldgettersStack gap="xl">
      {data.seasons.length > 0 || hasStats ? (
        <GoldgettersToolbar>
          <GoldgettersToolbarGroup>
            {data.seasons.length > 0 ? (
              <div className="flex w-full flex-col gap-1.5 sm:w-auto sm:flex-row sm:items-center sm:gap-3">
                <SeasonSelect
                  seasons={data.seasons}
                  selectedSeasonId={data.selectedSeasonId}
                  onSeasonChange={handleSeasonChange}
                  busy={showSeasonLoading}
                  triggerRef={seasonTriggerRef}
                />
                <p
                  role={transition ? undefined : 'status'}
                  aria-live={transition ? undefined : 'polite'}
                  aria-atomic={transition ? undefined : 'true'}
                  className="min-h-5 text-sm leading-5 text-brand-muted sm:min-w-60"
                >
                  {seasonStatusText}
                </p>
              </div>
            ) : null}
            {showSections ? (
              <FilterButtonGroup
                ariaLabel="Wedstrijdtype"
                options={[
                  { value: 'competition', label: 'Competitie' },
                  { value: 'friendly', label: 'Vriendschappelijk' },
                ]}
                value={category}
                onValueChange={setCategory}
              />
            ) : null}
          </GoldgettersToolbarGroup>

          <GoldgettersToolbarGroup>
            {showSections ? (
              <StatisticsAnchorNav
                showMinuteSection={showMinuteSection}
                showOpponents={showOpponents}
              />
            ) : null}
          </GoldgettersToolbarGroup>
        </GoldgettersToolbar>
      ) : null}

      {!showSections ? (
        <BodyText size="base" tone="muted">
          Er zijn momenteel geen wedstrijdstatistieken beschikbaar.
        </BodyText>
      ) : (
        <div>
          <GoldgettersStack gap="xl">
            <section id="topschutters" aria-labelledby="topschutters-heading">
              <GoldgettersStack gap="md">
                <GoldgettersStack gap="sm">
                  <SectionLabel>Aanvallend rendement</SectionLabel>
                  <DisplayTitle asChild size="panel">
                    <h2 id="topschutters-heading">Topschutters</h2>
                  </DisplayTitle>
                </GoldgettersStack>

                <GoldgettersCard>
                  <GoldgettersCardContent>
                    <ScorersTable
                      players={activePlayers}
                      emptyMessage={
                        category === 'competition'
                          ? 'Geen spelersstatistieken gevonden voor competitiewedstrijden.'
                          : 'Geen spelersstatistieken gevonden voor vriendschappelijke wedstrijden.'
                      }
                    />
                  </GoldgettersCardContent>
                </GoldgettersCard>
              </GoldgettersStack>
            </section>

            <section id="resultaten" aria-labelledby="resultaten-heading">
              <GoldgettersStack gap="md">
                <GoldgettersStack gap="sm">
                  <SectionLabel>Balans</SectionLabel>
                  <DisplayTitle asChild size="panel">
                    <h2 id="resultaten-heading">Resultaten</h2>
                  </DisplayTitle>
                </GoldgettersStack>

                <GoldgettersGrid columns="two" gap="lg">
                  <GoldgettersCard variant="warm">
                    <GoldgettersCardContent>
                      <StatisticsOutcomeBreakdown
                        title={categoryLabel}
                        matchCount={activeResults.matchCount}
                        wins={activeResults.wins}
                        draws={activeResults.draws}
                        losses={activeResults.losses}
                      />
                    </GoldgettersCardContent>
                  </GoldgettersCard>
                  <GoldgettersCard>
                    <GoldgettersCardContent>
                      <StatisticsGoalBalance
                        title={categoryLabel}
                        matchCount={activeResults.matchCount}
                        goalsFor={activeResults.goalsFor}
                        goalsAgainst={activeResults.goalsAgainst}
                      />
                    </GoldgettersCardContent>
                  </GoldgettersCard>
                </GoldgettersGrid>
              </GoldgettersStack>
            </section>

            {showMinuteSection ? (
              <section id="tijdstip" aria-labelledby="tijdstip-heading">
                <GoldgettersStack gap="md">
                  <GoldgettersStack gap="sm">
                    <SectionLabel>Minuut per minuut</SectionLabel>
                    <DisplayTitle asChild size="panel">
                      <h2 id="tijdstip-heading">Tijdstip van doelpunten</h2>
                    </DisplayTitle>
                  </GoldgettersStack>

                  <GoldgettersCard>
                    <GoldgettersCardHeader>
                      <DisplayTitle asChild size="detail">
                        <h3>Doelpunten en tegendoelpunten</h3>
                      </DisplayTitle>
                      <BodyText size="base" tone="muted">
                        {activeGoalMinutes.reduce(
                          (sum, bucket) => sum + bucket.scored,
                          0,
                        )}{' '}
                        doelpunten ·{' '}
                        {activeGoalMinutes.reduce(
                          (sum, bucket) => sum + bucket.conceded,
                          0,
                        )}{' '}
                        tegendoelpunten
                      </BodyText>
                    </GoldgettersCardHeader>
                    <GoldgettersCardContent>
                      <StatisticsMinuteDistribution
                        buckets={activeGoalMinutes}
                      />
                    </GoldgettersCardContent>
                  </GoldgettersCard>
                </GoldgettersStack>
              </section>
            ) : null}

            <section id="zalen" aria-labelledby="zalen-heading">
              <GoldgettersStack gap="md">
                <GoldgettersStack gap="sm">
                  <SectionLabel>Accommodaties</SectionLabel>
                  <DisplayTitle asChild size="panel">
                    <h2 id="zalen-heading">Zalen</h2>
                  </DisplayTitle>
                </GoldgettersStack>

                <GoldgettersCard>
                  <GoldgettersCardContent spacing="compact">
                    <VenuesTable
                      venues={activeVenues}
                      emptyMessage="Geen zaalstatistieken gevonden voor dit seizoen."
                    />
                  </GoldgettersCardContent>
                </GoldgettersCard>
              </GoldgettersStack>
            </section>
          </GoldgettersStack>
        </div>
      )}

      {showOpponents ? <OpponentsSection opponents={opponents} /> : null}
    </GoldgettersStack>
  );
}

function StatisticsAnchorNav({
  showMinuteSection,
  showOpponents,
}: {
  showMinuteSection: boolean;
  showOpponents: boolean;
}) {
  return (
    <GoldgettersAnchorNav aria-label="Sectienavigatie">
      <Button variant="ghost" size="sm" asChild>
        <Link href="#topschutters">Algemeen</Link>
      </Button>
      <Button variant="ghost" size="sm" asChild>
        <Link href="#resultaten">Resultaten</Link>
      </Button>
      {showMinuteSection ? (
        <Button variant="ghost" size="sm" asChild>
          <Link href="#tijdstip">Tijdstip</Link>
        </Button>
      ) : null}
      <Button variant="ghost" size="sm" asChild>
        <Link href="#zalen">Zalen</Link>
      </Button>
      {showOpponents ? (
        <Button variant="ghost" size="sm" asChild>
          <Link href="#tegenstanders">Tegenstanders</Link>
        </Button>
      ) : null}
    </GoldgettersAnchorNav>
  );
}

function OpponentsSection({
  opponents,
}: {
  opponents: readonly PublicOpponentStatsRow[];
}) {
  return (
    <section id="tegenstanders" aria-labelledby="tegenstanders-heading">
      <GoldgettersStack gap="md">
        <GoldgettersStack gap="sm">
          <SectionLabel>Onderlinge balans</SectionLabel>
          <DisplayTitle asChild size="panel">
            <h2 id="tegenstanders-heading">Tegenstanders</h2>
          </DisplayTitle>
        </GoldgettersStack>

        <GoldgettersCard>
          <GoldgettersCardContent spacing="compact">
            <OpponentsTable opponents={opponents} />
          </GoldgettersCardContent>
        </GoldgettersCard>
      </GoldgettersStack>
    </section>
  );
}

export function StatisticsPageLayout({ children }: { children: ReactNode }) {
  return (
    <GoldgettersStage variant="spotlight">
      <GoldgettersContainer spacing="sm">
        <GoldgettersStack gap="xl">
          <StatisticsIntro />
          {children}
        </GoldgettersStack>
      </GoldgettersContainer>
    </GoldgettersStage>
  );
}
