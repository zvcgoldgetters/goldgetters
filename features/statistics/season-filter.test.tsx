import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { PublicStatisticsData } from './data';
import {
  LOADING_STATUS_DELAY_MS,
  StatisticsTransitionProvider,
  useStatisticsTransition,
} from './season-transition-context';
import { StatisticsContent, StatisticsPageLayout } from './statistics-view';

class ResizeObserverStub {
  observe() {}
  unobserve() {}
  disconnect() {}
}

vi.stubGlobal('ResizeObserver', ResizeObserverStub);

const pushMock = vi.fn();
const prefetchMock = vi.fn();
const pathnameMock = vi.fn(() => '/statistieken/1');
const isPendingMock = vi.fn(() => false);

const FIRST_SEASON_MATCHES = 4;
const SECOND_SEASON_MATCHES = 7;
const THIRD_SEASON_MATCHES = 9;
const ALL_SEASONS_MATCHES = 11;
const GOALS_PER_MATCH = 2;

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    push: pushMock,
    prefetch: prefetchMock,
  }),
  usePathname: () => pathnameMock(),
}));

vi.mock('react', async () => {
  const actual = await vi.importActual<Record<string, unknown>>('react');
  return {
    ...actual,
    useTransition: () => [
      isPendingMock(),
      (callback: () => void) => {
        callback();
      },
    ],
  };
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  pushMock.mockReset();
  prefetchMock.mockReset();
  pathnameMock.mockReturnValue('/statistieken/1');
  isPendingMock.mockReturnValue(false);
});

function buildSeasonData(
  selectedSeasonId: string | null,
  matchCount: number,
): PublicStatisticsData {
  return {
    seasons: [
      { id: 1, name: '2025-2026' },
      { id: 2, name: '2024-2025' },
      { id: 3, name: '2023-2024' },
    ],
    selectedSeasonId,
    divisionName: 'Competitie',
    matchCount,
    team: {
      goals: matchCount,
      assists: 0,
      ownGoalsFor: 0,
      ownGoalsAgainst: 0,
      totalGoalsFor: matchCount,
      yellowCards: 0,
      redCards: 0,
    },
    players: [],
    playersByCategory: {
      competition: [],
      friendly: [],
    },
    results: {
      competition: {
        matchCount,
        wins: matchCount,
        draws: 0,
        losses: 0,
        goalsFor: matchCount * GOALS_PER_MATCH,
        goalsAgainst: matchCount,
      },
      friendly: {
        matchCount: 0,
        wins: 0,
        draws: 0,
        losses: 0,
        goalsFor: 0,
        goalsAgainst: 0,
      },
    },
    goalMinutes: [],
    goalMinutesByCategory: {
      competition: [],
      friendly: [],
    },
    venues: [],
    venuesByCategory: {
      competition: [],
      friendly: [],
    },
  };
}

function renderContent(data: PublicStatisticsData) {
  return (
    <StatisticsPageLayout>
      <StatisticsContent data={data} />
    </StatisticsPageLayout>
  );
}

function renderWithProvider(data: PublicStatisticsData) {
  return (
    <StatisticsTransitionProvider>
      <StatisticsPageLayout>
        <StatisticsContent key={data.selectedSeasonId} data={data} />
      </StatisticsPageLayout>
    </StatisticsTransitionProvider>
  );
}

function advancePastDelay() {
  act(() => {
    vi.advanceTimersByTime(LOADING_STATUS_DELAY_MS);
  });
}

function observeAnnouncements(element: HTMLElement) {
  const onAnnouncement = vi.fn<(text: string) => void>();
  const observer = new MutationObserver(() => {
    onAnnouncement(element.textContent);
  });
  observer.observe(element, {
    childList: true,
    characterData: true,
    subtree: true,
  });
  return {
    getSeen: () => onAnnouncement.mock.calls.map(([text]) => text),
    reset: () => onAnnouncement.mockReset(),
    disconnect: () => observer.disconnect(),
  };
}

type TransitionApi = ReturnType<typeof useStatisticsTransition>;

describe('Statistics season filter synchronization', () => {
  it('delays loading text until threshold and keeps applied season and results visible', () => {
    vi.useFakeTimers();
    const firstSeason = buildSeasonData('1', FIRST_SEASON_MATCHES);
    const secondSeason = buildSeasonData('2', SECOND_SEASON_MATCHES);
    const { rerender } = render(renderContent(firstSeason));

    const trigger = screen.getByRole('combobox', { name: 'Kies seizoen' });
    const status = screen.getByRole('status');
    const results = screen.getByRole('region', { name: 'Resultaten' });

    expect(trigger.textContent).toContain('Seizoen 2025-2026');
    expect(trigger.hasAttribute('disabled')).toBe(false);
    expect(trigger.getAttribute('aria-busy')).toBeNull();
    expect(status.getAttribute('aria-live')).toBe('polite');
    expect(status.getAttribute('aria-atomic')).toBe('true');
    expect(status.textContent).toBe('Statistieken voor 2025-2026');
    expect(within(results).getByText('4 gespeelde wedstrijden')).toBeTruthy();

    isPendingMock.mockReturnValue(true);
    fireEvent.click(trigger);
    fireEvent.click(screen.getByRole('option', { name: 'Seizoen 2024-2025' }));
    expect(pushMock).toHaveBeenCalledWith('/statistieken/2', { scroll: false });

    rerender(renderContent(firstSeason));
    // Below threshold: no premature laden... flash.
    expect(status.textContent).toBe('Statistieken voor 2025-2026');
    expect(trigger.getAttribute('aria-busy')).toBeNull();

    advancePastDelay();

    expect(trigger.textContent).toContain('Seizoen 2025-2026');
    expect(trigger.hasAttribute('disabled')).toBe(false);
    expect(trigger.getAttribute('aria-busy')).toBe('true');
    expect(status.textContent).toBe('2024-2025 laden…');
    expect(within(results).getByText('4 gespeelde wedstrijden')).toBeTruthy();

    isPendingMock.mockReturnValue(false);
    rerender(renderContent(secondSeason));

    expect(trigger.textContent).toContain('Seizoen 2024-2025');
    expect(trigger.getAttribute('aria-busy')).toBeNull();
    expect(status.textContent).toBe('Statistieken voor 2024-2025');
    expect(within(results).getByText('7 gespeelde wedstrijden')).toBeTruthy();
  });

  it('announces alle seizoenen loading and settled states without dropping applied data', () => {
    vi.useFakeTimers();
    const firstSeason = buildSeasonData('1', FIRST_SEASON_MATCHES);
    const allSeasons = buildSeasonData(null, ALL_SEASONS_MATCHES);
    const { rerender } = render(renderContent(firstSeason));

    const trigger = screen.getByRole('combobox', { name: 'Kies seizoen' });
    const status = screen.getByRole('status');

    isPendingMock.mockReturnValue(true);
    fireEvent.click(trigger);
    fireEvent.click(screen.getByRole('option', { name: 'Alle seizoenen' }));
    expect(pushMock).toHaveBeenCalledWith('/statistieken/all', {
      scroll: false,
    });

    rerender(renderContent(firstSeason));
    expect(status.textContent).toBe('Statistieken voor 2025-2026');

    advancePastDelay();
    expect(trigger.textContent).toContain('Seizoen 2025-2026');
    expect(status.textContent).toBe('Alle seizoenen laden…');

    isPendingMock.mockReturnValue(false);
    rerender(renderContent(allSeasons));
    expect(trigger.textContent).toContain('Alle seizoenen');
    expect(status.textContent).toBe('Statistieken voor alle seizoenen');
  });

  it('ignores re-selecting the already applied season', () => {
    render(renderContent(buildSeasonData('1', FIRST_SEASON_MATCHES)));

    const trigger = screen.getByRole('combobox', { name: 'Kies seizoen' });
    fireEvent.click(trigger);
    fireEvent.click(screen.getByRole('option', { name: 'Seizoen 2025-2026' }));

    expect(pushMock).not.toHaveBeenCalled();
    expect(screen.getByRole('status').textContent).toBe(
      'Statistieken voor 2025-2026',
    );
  });

  it('settles cached switches directly with zero laden… flash or live-region announcement', () => {
    vi.useFakeTimers();
    const firstSeason = buildSeasonData('1', FIRST_SEASON_MATCHES);
    const secondSeason = buildSeasonData('2', SECOND_SEASON_MATCHES);
    const { rerender } = render(renderWithProvider(firstSeason));

    const liveStatus = screen.getByRole('status');
    const tracker = observeAnnouncements(liveStatus);

    const trigger = screen.getByRole('combobox', { name: 'Kies seizoen' });
    isPendingMock.mockReturnValue(true);
    fireEvent.click(trigger);
    fireEvent.click(screen.getByRole('option', { name: 'Seizoen 2024-2025' }));

    act(() => {
      vi.advanceTimersByTime(LOADING_STATUS_DELAY_MS - 1);
    });
    expect(liveStatus.textContent).toBe('');

    isPendingMock.mockReturnValue(false);
    rerender(renderWithProvider(secondSeason));
    advancePastDelay();

    tracker.disconnect();
    expect(liveStatus.textContent).toBe('Statistieken voor 2024-2025');
    expect(tracker.getSeen().some((text) => text.includes('laden…'))).toBe(
      false,
    );
  });

  it('cancels cleanly on A -> B -> A without announcing A as loading or leaving stale B state', () => {
    vi.useFakeTimers();
    const firstSeason = buildSeasonData('1', FIRST_SEASON_MATCHES);
    const { rerender } = render(renderWithProvider(firstSeason));

    const liveStatus = screen.getByRole('status');
    const tracker = observeAnnouncements(liveStatus);

    const trigger = screen.getByRole('combobox', { name: 'Kies seizoen' });
    isPendingMock.mockReturnValue(true);
    fireEvent.click(trigger);
    fireEvent.click(screen.getByRole('option', { name: 'Seizoen 2024-2025' }));

    // Re-select A before threshold fires.
    fireEvent.click(trigger);
    fireEvent.click(screen.getByRole('option', { name: 'Seizoen 2025-2026' }));
    expect(pushMock).toHaveBeenLastCalledWith('/statistieken/1', {
      scroll: false,
    });

    rerender(renderWithProvider(firstSeason));
    advancePastDelay();

    expect(liveStatus.textContent).toBe('Statistieken voor 2025-2026');
    expect(trigger.getAttribute('aria-busy')).toBeNull();
    expect(tracker.getSeen().some((text) => text.includes('laden…'))).toBe(
      false,
    );

    // Repeat A -> B -> A after B already showed loading.
    tracker.reset();
    fireEvent.click(trigger);
    fireEvent.click(screen.getByRole('option', { name: 'Seizoen 2024-2025' }));
    advancePastDelay();
    expect(liveStatus.textContent).toBe('2024-2025 laden…');
    expect(trigger.getAttribute('aria-busy')).toBe('true');

    fireEvent.click(trigger);
    fireEvent.click(screen.getByRole('option', { name: 'Seizoen 2025-2026' }));
    rerender(renderWithProvider(firstSeason));

    tracker.disconnect();
    expect(liveStatus.textContent).toBe('Statistieken voor 2025-2026');
    expect(trigger.getAttribute('aria-busy')).toBeNull();
    expect(tracker.getSeen()).not.toContain('2025-2026 laden…');
  });

  it('switches pending target cleanly on A -> B -> C and settles on C', () => {
    vi.useFakeTimers();
    const firstSeason = buildSeasonData('1', FIRST_SEASON_MATCHES);
    const thirdSeason = buildSeasonData('3', THIRD_SEASON_MATCHES);
    const { rerender } = render(renderWithProvider(firstSeason));

    const liveStatus = screen.getByRole('status');
    const trigger = screen.getByRole('combobox', { name: 'Kies seizoen' });

    isPendingMock.mockReturnValue(true);
    fireEvent.click(trigger);
    fireEvent.click(screen.getByRole('option', { name: 'Seizoen 2024-2025' }));
    advancePastDelay();
    expect(liveStatus.textContent).toBe('2024-2025 laden…');

    fireEvent.click(trigger);
    fireEvent.click(screen.getByRole('option', { name: 'Seizoen 2023-2024' }));
    expect(pushMock).toHaveBeenLastCalledWith('/statistieken/3', {
      scroll: false,
    });
    expect(liveStatus.textContent).toBe('2023-2024 laden…');
    expect(trigger.textContent).toContain('Seizoen 2025-2026');

    isPendingMock.mockReturnValue(false);
    rerender(renderWithProvider(thirdSeason));
    expect(liveStatus.textContent).toBe('Statistieken voor 2023-2024');
    expect(
      screen.getByRole('combobox', { name: 'Kies seizoen' }).textContent,
    ).toContain('Seizoen 2023-2024');
  });

  it('clears pending season state after a failed navigation so stale loading never reappears', () => {
    vi.useFakeTimers();
    const firstSeason = buildSeasonData('1', FIRST_SEASON_MATCHES);
    const { rerender } = render(renderWithProvider(firstSeason));

    const liveStatus = screen.getByRole('status');
    const trigger = screen.getByRole('combobox', { name: 'Kies seizoen' });

    isPendingMock.mockReturnValue(true);
    fireEvent.click(trigger);
    fireEvent.click(screen.getByRole('option', { name: 'Seizoen 2024-2025' }));
    advancePastDelay();
    expect(liveStatus.textContent).toBe('2024-2025 laden…');

    // Navigation finishes without changing the applied season.
    isPendingMock.mockReturnValue(false);
    rerender(renderWithProvider(firstSeason));
    expect(liveStatus.textContent).toBe('Statistieken voor 2025-2026');
    expect(trigger.getAttribute('aria-busy')).toBeNull();

    // Unrelated pending transition must not resurface B's label against A.
    isPendingMock.mockReturnValue(true);
    rerender(renderWithProvider(firstSeason));
    expect(trigger.getAttribute('aria-busy')).toBeNull();
    expect(liveStatus.textContent).toBe('Statistieken voor 2025-2026');
  });

  it('keeps one persistent status region and restores trigger focus across remounts', () => {
    vi.useFakeTimers();
    const firstSeason = buildSeasonData('1', FIRST_SEASON_MATCHES);
    const secondSeason = buildSeasonData('2', SECOND_SEASON_MATCHES);

    const { rerender } = render(renderWithProvider(firstSeason));
    const statusNodes = screen.getAllByRole('status');
    expect(statusNodes).toHaveLength(1);
    const liveStatus = statusNodes[0];

    const trigger = screen.getByRole('combobox', { name: 'Kies seizoen' });
    trigger.focus();
    expect(document.activeElement).toBe(trigger);

    isPendingMock.mockReturnValue(true);
    fireEvent.click(trigger);
    fireEvent.click(screen.getByRole('option', { name: 'Seizoen 2024-2025' }));
    advancePastDelay();
    expect(liveStatus.textContent).toBe('2024-2025 laden…');

    isPendingMock.mockReturnValue(false);
    rerender(renderWithProvider(secondSeason));

    const newTrigger = screen.getByRole('combobox', { name: 'Kies seizoen' });
    expect(newTrigger).not.toBe(trigger);
    expect(document.activeElement).toBe(newTrigger);
    expect(screen.getAllByRole('status')).toEqual([liveStatus]);
    expect(liveStatus.textContent).toBe('Statistieken voor 2024-2025');
  });

  it('captures synchronous focus return before passive effects and still cancels when tabbing away', () => {
    const onContext = vi.fn<(api: TransitionApi) => void>();
    function Harness() {
      onContext(useStatisticsTransition());
      return (
        <div>
          <button type="button">Trigger A</button>
          <button type="button">Other Control</button>
        </div>
      );
    }

    render(
      <StatisticsTransitionProvider>
        <Harness />
      </StatisticsTransitionProvider>,
    );

    const getApi = () => onContext.mock.lastCall?.[0] ?? null;
    const triggerA = screen.getByRole<HTMLButtonElement>('button', {
      name: 'Trigger A',
    });
    const otherControl = screen.getByRole('button', { name: 'Other Control' });
    const replacementTrigger = document.createElement('button');
    document.body.appendChild(replacementTrigger);

    // Focus begins on another element (like Radix SelectItem), then returns
    // synchronously in the same act turn immediately after beginTransition.
    otherControl.focus();
    act(() => {
      getApi()?.beginTransition('2', '2024-2025 laden…', triggerA);
      triggerA.focus();
    });

    act(() => {
      getApi()?.completeTransition(
        'Statistieken voor 2024-2025',
        replacementTrigger,
      );
    });
    expect(document.activeElement).toBe(replacementTrigger);

    // Moving focus away while pending must cancel restoration.
    otherControl.focus();
    act(() => {
      getApi()?.beginTransition('1', '2025-2026 laden…', triggerA);
      triggerA.focus();
      otherControl.focus();
    });

    act(() => {
      getApi()?.completeTransition(
        'Statistieken voor 2025-2026',
        replacementTrigger,
      );
    });
    expect(document.activeElement).toBe(otherControl);

    replacementTrigger.remove();
  });

  it('cancels stale pending state, timers, and listeners when navigating to a sibling route', () => {
    vi.useFakeTimers();
    const onContext = vi.fn<(api: TransitionApi) => void>();
    function Harness({ onStats }: { onStats: boolean }) {
      onContext(useStatisticsTransition());
      return onStats ? (
        <StatisticsPageLayout>
          <StatisticsContent
            data={buildSeasonData('1', FIRST_SEASON_MATCHES)}
          />
        </StatisticsPageLayout>
      ) : (
        <p>Tegenstander</p>
      );
    }

    const { rerender } = render(
      <StatisticsTransitionProvider>
        <Harness onStats />
      </StatisticsTransitionProvider>,
    );

    const getApi = () => onContext.mock.lastCall?.[0] ?? null;
    const liveStatus = screen.getByRole('status');
    const trigger = screen.getByRole('combobox', { name: 'Kies seizoen' });

    isPendingMock.mockReturnValue(true);
    fireEvent.click(trigger);
    fireEvent.click(screen.getByRole('option', { name: 'Seizoen 2024-2025' }));
    advancePastDelay();
    expect(liveStatus.textContent).toBe('2024-2025 laden…');
    expect(getApi()?.getPendingSeasonId()).toBe('2');

    // Navigate to a sibling route under app/(frontend)/statistieken/layout.tsx.
    pathnameMock.mockReturnValue('/statistieken/tegenstanders/voorbeeld');
    rerender(
      <StatisticsTransitionProvider>
        <Harness onStats={false} />
      </StatisticsTransitionProvider>,
    );

    expect(getApi()?.getPendingSeasonId()).toBeUndefined();
    expect(getApi()?.pendingLoading).toBeNull();
    expect(liveStatus.textContent).toBe('');
  });
});
