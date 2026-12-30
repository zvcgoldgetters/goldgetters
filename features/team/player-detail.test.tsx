import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { PlayerDetail } from './player-detail';
import type { PublicPlayerDetailData } from './player-data';

vi.mock('./player-charts', () => ({
  MIN_ASSIST_CHEMISTRY_TOTAL: 3,
  PlayerRatioDonut: ({
    goals,
    assists,
  }: {
    goals: number;
    assists: number;
  }) => (
    <div data-testid="ratio-donut">
      {goals}/{assists}
    </div>
  ),
  PlayerSeasonTrendChart: ({ mode }: { mode?: string }) => (
    <div data-testid="season-trend-chart" data-mode={mode ?? 'total'} />
  ),
  PlayerAssistButterflyChart: ({ mode }: { mode?: string }) => (
    <div data-testid="assist-butterfly-chart" data-mode={mode ?? 'count'} />
  ),
  PlayerGoalTimingChart: () => <div data-testid="goal-timing-chart" />,
}));

function buildSampleData(
  overrides?: Partial<PublicPlayerDetailData>,
): PublicPlayerDetailData {
  const seasons = Array.from({ length: 8 }, (_, index) => {
    const matchCount = 10;
    const goals = 5 + index;
    const assists = 3;
    const teamGoalsPlayed = 25;
    return {
      seasonId: `s-${index}`,
      seasonName: `20${26 - index}-20${27 - index}`,
      matches: matchCount,
      goals,
      assists,
      yellowCards: 1,
      redCards: 0,
      wins: 6,
      draws: 2,
      losses: 2,
      teamGoalsPlayed,
      goalsPerMatch: Math.round((goals / matchCount) * 100) / 100,
      assistsPerMatch: Math.round((assists / matchCount) * 100) / 100,
      teamGoalSharePct: Math.round((goals / teamGoalsPlayed) * 100),
      teamAssistSharePct: Math.round((assists / teamGoalsPlayed) * 100),
    };
  });

  const matches = Array.from({ length: 12 }, (_, index) => ({
    matchId: String(413 + index),
    date: `2026-09-${String(22 - index).padStart(2, '0')}T20:00:00Z`,
    seasonName: '2026-2027',
    leagueName: 'Liga Zemst',
    homeTeamName: 'ZVC Goldgetters',
    awayTeamName: index === 0 ? 'FC Test' : `FC Tegenstander ${index}`,
    homeScore: 6,
    awayScore: 3,
    outcome: 'W' as const,
    goals: index === 0 ? 2 : 0,
    assists: index === 0 ? 1 : 0,
    teamGoals: 6,
    teamGoalSharePct: index === 0 ? 50 : 0,
    yellowCards: 0,
    redCards: 0,
  }));

  return {
    player: {
      id: '7',
      name: 'Robin Test',
      initials: 'RT',
      status: 'active',
      shirtNumber: 10,
      photo: null,
      position: 'outfield',
      clubRole: 'captain',
      joinedYear: 2018,
    },
    competition: {
      totals: {
        matches: 12,
        goals: 18,
        assists: 9,
        yellowCards: 2,
        redCards: 0,
        wins: 115,
        draws: 42,
        losses: 118,
        teamGoalsPlayed: 60,
        goalsPerMatch: 1.5,
        assistsPerMatch: 0.75,
        teamGoalSharePct: 30,
        teamAssistSharePct: 15,
      },
      seasons,
      matches,
      assistPartners: [
        {
          partnerId: '12',
          partnerName: 'Bjorn Oud',
          assistedBy: 4,
          assistsGiven: 3,
          total: 7,
          playerReceivedTotal: 10,
          partnerReceivedTotal: 6,
          assistedByPct: 40,
          assistsGivenPct: 50,
        },
      ],
      goalTimingBuckets: [
        { label: "1-5'", goals: 1 },
        { label: "55+'", goals: 2 },
      ],
    },
    friendly: {
      totals: {
        matches: 3,
        goals: 4,
        assists: 2,
        yellowCards: 0,
        redCards: 0,
        wins: 2,
        draws: 1,
        losses: 0,
        teamGoalsPlayed: 10,
        goalsPerMatch: 1.33,
        assistsPerMatch: 0.67,
        teamGoalSharePct: 40,
        teamAssistSharePct: 20,
      },
      seasons: [],
      matches: [],
      assistPartners: [],
      goalTimingBuckets: [],
    },
    ...overrides,
  };
}

function selectTab(name: string) {
  const tab = screen.getByRole('tab', { name });
  fireEvent.mouseDown(tab, { button: 0 });
  fireEvent.click(tab);
}

describe('PlayerDetail', () => {
  it('renders hero, privacy-safe fields, expandable seasons, butterfly table toggle, and links', () => {
    const baseData = buildSampleData();
    const matches = baseData.competition.matches.map((match, index) =>
      index === 0
        ? {
            ...match,
            teamGoalSharePct: undefined as unknown as number | null,
          }
        : match,
    );
    const data = {
      ...baseData,
      competition: { ...baseData.competition, matches },
    };
    render(<PlayerDetail data={data} />);

    expect(
      screen.getByRole('heading', { level: 1, name: 'Robin Test' }),
    ).toBeTruthy();
    const breadcrumb = screen.getByRole('navigation', { name: 'Navigatiepad' });
    expect(
      within(breadcrumb)
        .getByRole('link', { name: 'Team' })
        .getAttribute('href'),
    ).toBe('/team');
    expect(
      within(breadcrumb).getByText('Robin Test').getAttribute('aria-current'),
    ).toBe('page');
    expect(screen.queryByText(/licenseStatus/i)).toBeNull();
    expect(screen.queryByText(/Leeftijd/i)).toBeNull();
    expect(screen.getAllByText('50%').length).toBeGreaterThan(0);
    expect(screen.getByText(/n = 3 doelpunten/)).toBeTruthy();
    expect(screen.getByText(/Kleine steekproef/)).toBeTruthy();
    expect(screen.getAllByRole('columnheader', { name: 'D+A' })).toHaveLength(
      2,
    );
    expect(
      screen.getAllByRole('columnheader', { name: '% teamgoals' }),
    ).toHaveLength(2);
    expect(screen.getAllByTitle('3 D+A van 6 teamgoals')).toHaveLength(2);
    expect(screen.getAllByText('50%')).toHaveLength(2);
    expect(screen.queryByText(/undefined%/i)).toBeNull();
    expect(
      screen.getByTestId('season-trend-chart').parentElement?.parentElement
        ?.className,
    ).toContain('px-4 pt-8');
    const desktopMatchTable = screen
      .getByRole('region', { name: 'Wedstrijden speler, brede tabel' })
      .querySelector('table');
    expect(desktopMatchTable?.className).toContain('table-fixed');
    expect(desktopMatchTable?.className).not.toContain('min-w-[48rem]');

    // Expandable seasons: 6 initially, 8 after click
    const expandButton = screen.getByRole('button', {
      name: /Toon eerdere seizoenen \(2\)/i,
    });
    expect(expandButton).toBeTruthy();
    fireEvent.click(expandButton);
    expect(
      screen.getByRole('button', { name: /Toon minder seizoenen/i }),
    ).toBeTruthy();

    // Assist partners full table toggle with historical teammate link
    const toggleAssistTable = screen.getByRole('button', {
      name: /Toon volledige tabel/i,
    });
    fireEvent.click(toggleAssistTable);
    expect(
      screen.getByRole('link', { name: 'Bjorn Oud' }).getAttribute('href'),
    ).toBe('/team/12');

    // Toggle assist chemistry to percentage mode and verify raw counts + %
    selectTab('%');
    expect(
      screen.getByTestId('assist-butterfly-chart').getAttribute('data-mode'),
    ).toBe('percent');
    expect(screen.getByText(/40% \(4\/10\)/)).toBeTruthy();
    expect(screen.getByText(/50% \(3\/6\)/)).toBeTruthy();
    expect(screen.getByText(/min\. 3 assists/i)).toBeTruthy();
    const assistHeading = screen.getByRole('heading', {
      name: 'Assist van / Assist aan',
    });
    const assistToolbar = assistHeading.parentElement;
    expect(
      assistToolbar?.contains(screen.getByRole('tab', { name: '%' })),
    ).toBe(true);
    expect(
      assistToolbar?.contains(screen.getByText(/Aandeel in elkaars/)),
    ).toBe(false);

    // Toggle season trend chart between Totaal, Per wed., and % team
    expect(
      screen.getByTestId('season-trend-chart').getAttribute('data-mode'),
    ).toBe('total');
    selectTab('Per wed.');
    expect(
      screen.getByTestId('season-trend-chart').getAttribute('data-mode'),
    ).toBe('perMatch');
    selectTab('% team');
    expect(
      screen.getByTestId('season-trend-chart').getAttribute('data-mode'),
    ).toBe('teamShare');
    expect(screen.getByTitle('5 van 25 teamgoals')).toBeTruthy();

    // Balans (W/G/V) compact KPI renders large numbers without dropping digits
    expect(screen.getByText('115/42/118')).toBeTruthy();

    // Match history links to /wedstrijden/[id] with a single link per row (no duplicate score link)
    const matchLinks = screen.getAllByRole('link', {
      name: /ZVC Goldgetters – FC Test/i,
    });
    expect(matchLinks[0]?.getAttribute('href')).toBe('/wedstrijden/413');
    expect(
      screen.queryByRole('link', {
        name: /Bekijk wedstrijd ZVC Goldgetters – FC Test/i,
      }),
    ).toBeNull();

    // Wedstrijden speler show-more: 10 initially out of 12, then expand to 12
    const showMoreMatches = screen.getByRole('button', {
      name: /Toon meer \(2\)/i,
    });
    expect(showMoreMatches).toBeTruthy();
    fireEvent.click(showMoreMatches);
    expect(screen.getByRole('button', { name: /Toon minder$/i })).toBeTruthy();
  });

  it('hides category FilterTabs when only one category has data', () => {
    const data = buildSampleData({
      friendly: {
        totals: {
          matches: 0,
          goals: 0,
          assists: 0,
          yellowCards: 0,
          redCards: 0,
          wins: 0,
          draws: 0,
          losses: 0,
          teamGoalsPlayed: 0,
          goalsPerMatch: 0,
          assistsPerMatch: 0,
          teamGoalSharePct: null,
          teamAssistSharePct: null,
        },
        seasons: [],
        matches: [],
        assistPartners: [],
        goalTimingBuckets: [],
      },
    });

    render(<PlayerDetail data={data} />);

    expect(screen.queryByRole('tab', { name: 'Vriendschappelijk' })).toBeNull();
  });

  it('renders sparse historical player data and switches between both stat categories', () => {
    const data = buildSampleData({
      player: {
        ...buildSampleData().player,
        status: 'historical',
        shirtNumber: null,
        position: null,
        clubRole: null,
        joinedYear: null,
      },
      competition: {
        ...buildSampleData().competition,
        seasons: [],
        matches: [],
        assistPartners: [],
        goalTimingBuckets: [{ label: "1-5'", goals: 0 }],
      },
    });

    render(<PlayerDetail data={data} />);

    expect(
      screen.getByRole('heading', {
        name: 'Geen wedstrijdhistoriek beschikbaar',
      }),
    ).toBeTruthy();
    expect(
      screen.getByRole('heading', { level: 1, name: 'Robin Test' }),
    ).toBeTruthy();
    expect(
      screen.getByRole('navigation', { name: 'Navigatiepad' }),
    ).toBeTruthy();

    expect(screen.getByRole('tab', { name: 'Competitie' })).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', { name: 'Vriendschappelijk' }));
    expect(
      screen.queryByRole('heading', { name: 'Wedstrijden speler' }),
    ).toBeNull();
    expect(
      screen.queryByRole('heading', { name: 'Assist van / Assist aan' }),
    ).toBeNull();
    expect(
      screen.queryByRole('heading', { name: 'Tijdstip van doelpunten' }),
    ).toBeNull();
    expect(screen.queryByRole('heading', { name: 'Seizoenen' })).toBeNull();
  });
});
