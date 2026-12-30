import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { StatisticsLoadingSkeleton } from './statistics-skeleton';
import { SeasonSelect } from './season-select';
import { OpponentsTable } from './opponents-table';
import { OpponentDetailView } from './opponent-detail-view';
import { StatisticsContent, StatisticsPageLayout } from './statistics-view';

class ResizeObserverStub {
  observe() {}
  unobserve() {}
  disconnect() {}
}

vi.stubGlobal('ResizeObserver', ResizeObserverStub);

const pushMock = vi.fn();
const prefetchMock = vi.fn();

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    push: pushMock,
    prefetch: prefetchMock,
  }),
}));

afterEach(() => {
  cleanup();
  pushMock.mockReset();
});

function renderStatisticsPage(
  data: Parameters<typeof StatisticsContent>[0]['data'],
  opponents?: Parameters<typeof StatisticsContent>[0]['opponents'],
) {
  return render(
    <StatisticsPageLayout>
      <StatisticsContent data={data} opponents={opponents} />
    </StatisticsPageLayout>,
  );
}

const emptyTeam = {
  goals: 0,
  assists: 0,
  ownGoalsFor: 0,
  ownGoalsAgainst: 0,
  totalGoalsFor: 0,
  yellowCards: 0,
  redCards: 0,
};

describe('OpponentsTable', () => {
  it('exposes a named keyboard-focusable scrolling region with clear column labels', () => {
    render(
      <OpponentsTable
        opponents={[
          {
            opponentId: '10',
            opponentName: 'Tegenstander FC',
            matchCount: 2,
            wins: 1,
            draws: 1,
            losses: 0,
            goalsFor: 3,
            goalsAgainst: 1,
          },
        ]}
      />,
    );

    const region = screen.getByRole('region', {
      name: 'Statistieken per tegenstander',
    });
    expect(region.getAttribute('tabindex')).toBe('0');
    expect(region.className).toContain('focus-visible:outline-primary');
    expect(region.className).not.toContain('focus-visible:outline-ring');
    expect(region.className).toContain(
      '[&_[data-slot=table-container]]:overflow-visible',
    );
    expect(
      region.querySelector('[data-slot="table-container"]')?.className,
    ).toContain('overflow-x-auto');
    const zeroText = within(region).getByText('0');
    expect(zeroText.className).toContain('text-muted-foreground');
    expect(zeroText.className).not.toContain('text-muted-foreground/30');
    const headers = screen.getAllByRole('columnheader');
    expect(headers.map((heading) => heading.textContent)).toEqual([
      'Tegenstander',
      'Wed.',
      'W',
      'G',
      'V',
      'D+',
      'D-',
      'W%',
      'D+/w',
      'D-/w',
      '±/w',
    ]);
    expect(
      headers.slice(1).map((heading) => heading.getAttribute('aria-label')),
    ).toEqual([
      'Gespeeld',
      'Gewonnen',
      'Gelijk',
      'Verloren',
      'Doelpunten voor',
      'Doelpunten tegen',
      'Winstpercentage',
      'Doelpunten voor per wedstrijd',
      'Doelpunten tegen per wedstrijd',
      'Doelpuntensaldo per wedstrijd',
    ]);
    expect(screen.getByText(/Wed\. = gespeeld/)).toBeTruthy();
    expect(
      screen
        .getByRole('link', { name: 'Tegenstander FC' })
        .getAttribute('href'),
    ).toBe('/statistieken/tegenstanders/10');
  });

  it('links opponent rows using slug when available', () => {
    render(
      <OpponentsTable
        opponents={[
          {
            opponentId: '10',
            opponentSlug: 'hocus-focus',
            opponentName: 'Hocus Focus',
            matchCount: 1,
            wins: 0,
            draws: 0,
            losses: 1,
            goalsFor: 2,
            goalsAgainst: 8,
          },
        ]}
      />,
    );

    expect(
      screen.getByRole('link', { name: 'Hocus Focus' }).getAttribute('href'),
    ).toBe('/statistieken/tegenstanders/hocus-focus');
  });
});

describe('OpponentDetailView', () => {
  it('shows the club website, artwork, and an empty results message', () => {
    render(
      <OpponentDetailView
        opponent={{
          id: '12',
          slug: 'fixture-fc',
          name: 'Fixture FC',
          website: 'https://example.test/club',
          photo: { src: '/fixture-photo.webp', alt: 'Fixture team photo' },
          logo: { src: '/fixture-logo.webp', alt: 'Fixture crest' },
          stats: {
            matchCount: 0,
            lastMatchDate: null,
            wins: 0,
            draws: 0,
            losses: 0,
            goalsFor: 0,
            goalsAgainst: 0,
            goalDifference: 0,
          },
          matches: [],
        }}
      />,
    );

    expect(
      screen.getByText(
        'Er zijn nog geen gespeelde wedstrijden tegen Fixture FC.',
      ),
    ).toBeTruthy();
    const breadcrumb = screen.getByRole('navigation', { name: 'Navigatiepad' });
    expect(
      within(breadcrumb)
        .getByRole('link', { name: 'Statistieken' })
        .getAttribute('href'),
    ).toBe('/statistieken/all#tegenstanders');
    expect(
      within(breadcrumb).getByText('Fixture FC').getAttribute('aria-current'),
    ).toBe('page');
    const website = screen.getByRole('link', { name: 'example.test/club' });
    expect(website.getAttribute('href')).toBe('https://example.test/club');
    expect(website.getAttribute('rel')).toBe('noopener noreferrer');
    expect(
      screen.getByRole('img', { name: 'Fixture team photo' }),
    ).toBeTruthy();
    expect(screen.getByRole('img', { name: 'Fixture crest' })).toBeTruthy();
  });

  it('renders opponent stats, matches, and omits empty website section', () => {
    render(
      <OpponentDetailView
        opponent={{
          id: '10',
          slug: 'hocus-focus',
          name: 'Hocus Focus',
          website: null,
          photo: null,
          logo: null,
          stats: {
            matchCount: 1,
            lastMatchDate: '2026-12-16T21:30:00.000Z',
            wins: 0,
            draws: 0,
            losses: 1,
            goalsFor: 2,
            goalsAgainst: 8,
            goalDifference: -6,
          },
          matches: [
            {
              id: '42',
              date: '2026-12-16T21:30:00.000Z',
              venueName: 'Paardenstraatje',
              homeTeamName: 'Hocus Focus',
              awayTeamName: 'ZVC Goldgetters',
              homeScore: 8,
              awayScore: 2,
              opponentAtHome: true,
              outcome: 'V',
            },
          ],
        }}
      />,
    );

    expect(
      screen.getByRole('heading', { level: 1, name: 'Hocus Focus' }),
    ).toBeTruthy();
    expect(screen.queryByText('Ploeginformatie')).toBeNull();
    expect(screen.getByText(/Paardenstraatje/)).toBeTruthy();
    expect(screen.getByText('-6')).toBeTruthy();
    expect(
      screen.getByRole('heading', { name: 'Ploegstatistieken' }),
    ).toBeTruthy();
    const matches = within(
      screen.getByRole('table', { name: 'Wedstrijden tegen Hocus Focus' }),
    );
    expect(matches.getByText('Verlies')).toBeTruthy();
    expect(matches.queryByRole('link', { name: 'Hocus Focus' })).toBeNull();
    const matchLink = matches.getByRole('link', {
      name: /^Wedstrijd Hocus Focus tegen ZVC Goldgetters, 8-2, /,
    });
    expect(matchLink.getAttribute('href')).toBe('/wedstrijden/42');
    expect(matchLink.textContent).toContain('8 – 2');
    expect(matchLink.querySelector('a')).toBeNull();
    expect(matchLink.className).toContain('focus-visible:outline-primary');
    expect(matchLink.className).not.toContain('focus-visible:outline-ring');
  });
});

describe('StatisticsPage', () => {
  it('renders editorial header, season select, scorers table tabs, results, and minute chart', () => {
    const competitionPlayers = [
      {
        playerId: 10,
        playerName: 'Jan Janssens',
        shirtNumber: 10,
        appearances: 2,
        goals: 3,
        assists: 2,
        yellowCards: 1,
        redCards: 0,
        ownGoals: 0,
      },
      {
        playerId: 11,
        playerName: 'Piet Peeters',
        shirtNumber: null,
        appearances: 2,
        goals: 2,
        assists: 2,
        yellowCards: 2,
        redCards: 1,
        ownGoals: 0,
      },
    ];

    const competitionGoalMinutes = [
      {
        label: "0-10'",
        scored: 2,
        scoredRegular: 2,
        scoredOwnGoal: 0,
        conceded: 1,
        concededRegular: 1,
        concededOwnGoal: 0,
      },
      {
        label: "11-20'",
        scored: 3,
        scoredRegular: 2,
        scoredOwnGoal: 1,
        conceded: 2,
        concededRegular: 1,
        concededOwnGoal: 1,
      },
    ];
    const friendlyGoalMinutes = [
      {
        label: "0-10'",
        scored: 1,
        scoredRegular: 1,
        scoredOwnGoal: 0,
        conceded: 2,
        concededRegular: 2,
        concededOwnGoal: 0,
      },
    ];
    const competitionVenues = [
      {
        venueId: 50,
        venueName: 'Sporthal Kouter',
        matchCount: 2,
        wins: 2,
        draws: 0,
        losses: 0,
        goalsFor: 8,
        goalsAgainst: 3,
        lastPlayedAt: '2026-11-01',
      },
      {
        venueId: 51,
        venueName: 'De Nekker',
        matchCount: 1,
        wins: 0,
        draws: 0,
        losses: 1,
        goalsFor: 1,
        goalsAgainst: 4,
        lastPlayedAt: '2026-10-10',
      },
    ];
    const friendlyVenues = [
      {
        venueId: 52,
        venueName: 'Sporthal Meise',
        matchCount: 1,
        wins: 0,
        draws: 0,
        losses: 1,
        goalsFor: 1,
        goalsAgainst: 2,
        lastPlayedAt: '2026-09-01',
      },
    ];

    renderStatisticsPage({
      seasons: [{ id: 1, name: '2026-2027' }],
      selectedSeasonId: '1',
      divisionName: 'JM Silver Liga',
      matchCount: 3,
      team: {
        goals: 5,
        assists: 4,
        ownGoalsFor: 1,
        ownGoalsAgainst: 0,
        totalGoalsFor: 6,
        yellowCards: 2,
        redCards: 1,
      },
      players: competitionPlayers,
      playersByCategory: {
        competition: competitionPlayers,
        friendly: [
          {
            playerId: 12,
            playerName: 'Karel Vermeer',
            shirtNumber: 5,
            appearances: 1,
            goals: 1,
            assists: 0,
            yellowCards: 0,
            redCards: 0,
            ownGoals: 0,
          },
        ],
      },
      results: {
        competition: {
          matchCount: 2,
          wins: 1,
          draws: 1,
          losses: 0,
          goalsFor: 8,
          goalsAgainst: 3,
        },
        friendly: {
          matchCount: 1,
          wins: 0,
          draws: 0,
          losses: 1,
          goalsFor: 1,
          goalsAgainst: 2,
        },
      },
      goalMinutes: competitionGoalMinutes,
      goalMinutesByCategory: {
        competition: competitionGoalMinutes,
        friendly: friendlyGoalMinutes,
      },
      venues: competitionVenues,
      venuesByCategory: {
        competition: competitionVenues,
        friendly: friendlyVenues,
      },
    });

    expect(
      screen.getByRole('heading', { name: 'Statistieken', level: 1 }),
    ).toBeTruthy();
    expect(screen.queryByText('JM Silver Liga')).toBeNull();
    expect(screen.getByRole('combobox', { name: 'Kies seizoen' })).toBeTruthy();
    expect(
      screen.getByRole('link', { name: 'Resultaten' }).getAttribute('href'),
    ).toBe('#resultaten');
    expect(
      screen.getByRole('link', { name: 'Zalen' }).getAttribute('href'),
    ).toBe('#zalen');

    const resultsSection = screen.getByRole('region', { name: 'Resultaten' });
    expect(
      within(resultsSection).getByText('2 gespeelde wedstrijden'),
    ).toBeTruthy();
    expect(
      within(resultsSection).getAllByText('1 (50%)').length,
    ).toBeGreaterThan(0);
    expect(
      within(resultsSection).getByRole('heading', { name: 'Doelpuntenbalans' }),
    ).toBeTruthy();
    expect(within(resultsSection).getByText('+5')).toBeTruthy();
    expect(within(resultsSection).getByText('4.00 / wedstr.')).toBeTruthy();
    expect(within(resultsSection).getByText('1.50 / wedstr.')).toBeTruthy();
    expect(
      within(resultsSection).queryByText('1 gespeelde wedstrijden'),
    ).toBeNull();
    expect(
      within(resultsSection).getByLabelText(
        'Competitie: 1 winst, 1 gelijkspel, 0 verlies',
      ),
    ).toBeTruthy();
    expect(
      within(resultsSection).queryByLabelText(
        'Vriendschappelijk: 0 winst, 0 gelijkspel, 1 verlies',
      ),
    ).toBeNull();

    const scorersSection = screen.getByRole('region', { name: 'Topschutters' });
    expect(within(scorersSection).getByText('Jan Janssens')).toBeTruthy();
    expect(within(scorersSection).getByText('#10')).toBeTruthy();
    expect(within(scorersSection).getByText('Piet Peeters')).toBeTruthy();
    expect(within(scorersSection).getByText('1.50')).toBeTruthy();

    const initialRows = within(scorersSection).getAllByRole('row');
    const janCells = within(initialRows[1]).getAllByRole('cell');
    const pietCells = within(initialRows[2]).getAllByRole('cell');
    const appearancesCol = 1;
    const goalsCol = 2;
    const assistsCol = 3;
    const yellowCol = 8;
    const redCol = 9;
    expect(
      janCells[appearancesCol].style.getPropertyValue('--heatmap-bg'),
    ).toBe('rgba(34, 197, 94, 0.320)');
    expect(within(janCells[appearancesCol]).getByText('2').className).toContain(
      'font-bold',
    );
    expect(
      within(janCells[appearancesCol]).getByLabelText('1e plaats'),
    ).toBeTruthy();
    expect(janCells[appearancesCol].className).toContain('px-1.5');
    expect(janCells[goalsCol].style.getPropertyValue('--heatmap-bg')).toBe(
      'rgba(34, 197, 94, 0.320)',
    );
    expect(janCells[goalsCol].className).toContain('bg-(--heatmap-bg)');
    expect(janCells[goalsCol].className).not.toContain('bg-brand-success');
    expect(janCells[goalsCol].className).not.toContain('gold-move');
    const janGoalsText = within(janCells[goalsCol]).getByText('3');
    expect(janGoalsText.className).not.toContain('text-gold');
    expect(janGoalsText.className).toContain('font-bold');
    expect(janGoalsText.className).toContain('text-foreground');
    expect(within(janCells[goalsCol]).getByLabelText('1e plaats')).toBeTruthy();
    expect(janGoalsText.parentElement?.className).toContain('justify-end');
    expect(janCells[goalsCol].className).toContain('border-border/40');
    expect(janCells[yellowCol].style.getPropertyValue('--heatmap-bg')).toBe(
      'rgba(233, 98, 25, 0.260)',
    );
    expect(janCells[yellowCol].className).not.toContain('gold-move');
    expect(within(janCells[yellowCol]).queryByLabelText(/plaats/)).toBeNull();
    expect(janCells[redCol].getAttribute('style')).toBeNull();
    expect(within(janCells[redCol]).queryByLabelText(/plaats/)).toBeNull();
    expect(within(janCells[redCol]).getByText('0').className).toContain(
      'text-muted-foreground/30',
    );
    expect(pietCells[goalsCol].style.getPropertyValue('--heatmap-bg')).toBe(
      'rgba(167, 158, 50, 0.293)',
    );
    expect(
      within(pietCells[goalsCol]).getByLabelText('2e plaats'),
    ).toBeTruthy();
    expect(pietCells[assistsCol].style.getPropertyValue('--heatmap-bg')).toBe(
      'rgba(34, 197, 94, 0.320)',
    );
    expect(within(pietCells[assistsCol]).getByText('2').className).toContain(
      'font-bold',
    );
    expect(
      within(pietCells[assistsCol]).getByLabelText('1e plaats'),
    ).toBeTruthy();
    expect(pietCells[yellowCol].style.getPropertyValue('--heatmap-bg')).toBe(
      'rgba(220, 38, 38, 0.360)',
    );
    expect(within(pietCells[yellowCol]).queryByLabelText(/plaats/)).toBeNull();
    expect(pietCells[redCol].style.getPropertyValue('--heatmap-bg')).toBe(
      'rgba(220, 38, 38, 0.360)',
    );
    expect(within(pietCells[redCol]).queryByLabelText(/plaats/)).toBeNull();

    fireEvent.click(
      within(scorersSection).getByRole('button', { name: 'Speler' }),
    );
    const sortedRows = within(scorersSection).getAllByRole('row');
    expect(within(sortedRows[1]).getByText('Jan Janssens')).toBeTruthy();
    expect(
      within(scorersSection).getAllByLabelText('1e plaats').length,
    ).toBeGreaterThan(0);

    fireEvent.click(
      within(scorersSection).getByRole('button', { name: 'Speler' }),
    );
    const reversedRows = within(scorersSection).getAllByRole('row');
    expect(within(reversedRows[1]).getByText('Piet Peeters')).toBeTruthy();

    const minuteSection = screen.getByRole('region', {
      name: 'Tijdstip van doelpunten',
    });
    const minuteChart = within(minuteSection).getByLabelText(
      'Doelpunten en tegendoelpunten per 10 minuten',
    );
    expect(minuteChart).toBeTruthy();
    expect(minuteChart.className).toContain('aspect-auto');
    expect(minuteChart.className).toContain('h-56');
    expect(
      within(minuteSection).getByText('5 doelpunten · 3 tegendoelpunten'),
    ).toBeTruthy();

    const venuesSection = screen.getByRole('region', { name: 'Zalen' });
    const venueRows = within(venuesSection).getAllByRole('row');
    const kouterCells = within(venueRows[1]).getAllByRole('cell');
    const nekkerCells = within(venueRows[2]).getAllByRole('cell');
    const venueMatchesCol = 1;
    const venueWinsCol = 2;
    const venueLossesCol = 4;
    const venueGoalsAgainstCol = 6;
    const venueSaldoCol = 7;
    const venueWinRateCol = 8;
    const venueGoalsForAvgCol = 9;
    const venueGoalsAgainstAvgCol = 10;
    const venueSaldoAvgCol = 11;
    expect(within(venueRows[1]).getByText('Sporthal Kouter')).toBeTruthy();
    expect(within(venueRows[2]).getByText('De Nekker')).toBeTruthy();
    const kouterMatchesText = within(kouterCells[venueMatchesCol]).getByText(
      '2',
    );
    expect(kouterMatchesText.className).not.toContain('text-gold');
    expect(kouterMatchesText.className).toContain('font-bold');
    expect(
      kouterCells[venueMatchesCol].style.getPropertyValue('--heatmap-bg'),
    ).toBe('rgba(34, 197, 94, 0.320)');
    expect(kouterCells[venueMatchesCol].className).not.toContain(
      'bg-brand-success',
    );
    expect(
      within(kouterCells[venueMatchesCol]).getByLabelText('1e plaats'),
    ).toBeTruthy();
    expect(
      nekkerCells[venueMatchesCol].style.getPropertyValue('--heatmap-bg'),
    ).toBe('rgba(234, 138, 28, 0.280)');
    expect(
      within(nekkerCells[venueMatchesCol]).getByLabelText('2e plaats'),
    ).toBeTruthy();
    expect(
      kouterCells[venueWinsCol].style.getPropertyValue('--heatmap-bg'),
    ).toBe('rgba(34, 197, 94, 0.320)');
    expect(
      within(kouterCells[venueWinsCol]).getByText('2').className,
    ).toContain('font-bold');
    expect(
      within(kouterCells[venueWinsCol]).getByLabelText('1e plaats'),
    ).toBeTruthy();
    expect(
      within(kouterCells[venueSaldoCol]).getByLabelText('1e plaats'),
    ).toBeTruthy();
    expect(
      within(kouterCells[venueWinRateCol]).getByLabelText('1e plaats'),
    ).toBeTruthy();
    expect(
      within(kouterCells[venueGoalsForAvgCol]).getByLabelText('1e plaats'),
    ).toBeTruthy();
    expect(
      within(kouterCells[venueSaldoAvgCol]).getByLabelText('1e plaats'),
    ).toBeTruthy();
    expect(
      within(nekkerCells[venueSaldoCol]).queryByLabelText(/plaats/),
    ).toBeNull();
    expect(
      within(nekkerCells[venueLossesCol]).queryByLabelText(/plaats/),
    ).toBeNull();
    expect(
      within(nekkerCells[venueGoalsAgainstCol]).queryByLabelText(/plaats/),
    ).toBeNull();
    expect(
      within(nekkerCells[venueGoalsAgainstAvgCol]).queryByLabelText(/plaats/),
    ).toBeNull();
    expect(kouterCells[venueLossesCol].getAttribute('style')).toBeNull();
    expect(
      within(kouterCells[venueLossesCol]).getByText('0').className,
    ).toContain('text-muted-foreground/30');
    expect(
      kouterCells[venueGoalsAgainstCol].style.getPropertyValue('--heatmap-bg'),
    ).toBe('rgba(227, 88, 33, 0.300)');
    expect(
      nekkerCells[venueGoalsAgainstCol].style.getPropertyValue('--heatmap-bg'),
    ).toBe('rgba(220, 38, 38, 0.320)');
    expect(
      kouterCells[venueSaldoCol].style.getPropertyValue('--heatmap-bg'),
    ).toBe('rgba(34, 197, 94, 0.320)');
    expect(
      within(kouterCells[venueSaldoCol]).getByText('5').className,
    ).toContain('font-bold');
    expect(
      nekkerCells[venueLossesCol].style.getPropertyValue('--heatmap-bg'),
    ).toBe('rgba(220, 38, 38, 0.320)');
    expect(
      nekkerCells[venueSaldoCol].style.getPropertyValue('--heatmap-bg'),
    ).toBe('rgba(220, 38, 38, 0.360)');
    expect(
      within(kouterCells[venueWinRateCol]).getByText('100%').className,
    ).toContain('font-bold');
    expect(
      kouterCells[venueWinRateCol].style.getPropertyValue('--heatmap-bg'),
    ).toBe('rgba(34, 197, 94, 0.320)');
    expect(
      within(nekkerCells[venueWinRateCol]).getByText('0%').className,
    ).toContain('text-muted-foreground/30');
    expect(
      within(kouterCells[venueGoalsForAvgCol]).getByText('4.00').className,
    ).toContain('font-bold');
    expect(
      kouterCells[venueGoalsForAvgCol].style.getPropertyValue('--heatmap-bg'),
    ).toBe('rgba(34, 197, 94, 0.320)');
    expect(
      kouterCells[venueGoalsAgainstAvgCol].style.getPropertyValue(
        '--heatmap-bg',
      ),
    ).toBe('rgba(184, 153, 45, 0.270)');
    expect(
      nekkerCells[venueGoalsAgainstAvgCol].style.getPropertyValue(
        '--heatmap-bg',
      ),
    ).toBe('rgba(220, 38, 38, 0.320)');
    expect(
      within(kouterCells[venueSaldoAvgCol]).getByText('2.50').className,
    ).toContain('font-bold');
    expect(
      kouterCells[venueSaldoAvgCol].style.getPropertyValue('--heatmap-bg'),
    ).toBe('rgba(34, 197, 94, 0.320)');
    expect(
      within(nekkerCells[venueSaldoAvgCol]).getByText('-3.00'),
    ).toBeTruthy();
    expect(
      nekkerCells[venueSaldoAvgCol].style.getPropertyValue('--heatmap-bg'),
    ).toBe('rgba(220, 38, 38, 0.360)');
    expect(within(venueRows[1]).getByText('01/11/26')).toBeTruthy();

    fireEvent.click(
      within(venuesSection).getByRole('button', { name: 'Zaal' }),
    );
    const venuesSortedByName = within(venuesSection).getAllByRole('row');
    expect(within(venuesSortedByName[1]).getByText('De Nekker')).toBeTruthy();
    expect(
      within(venuesSortedByName[2]).getByText('Sporthal Kouter'),
    ).toBeTruthy();

    const categoryFilter = screen.getByRole('group', {
      name: 'Wedstrijdtype',
    });
    const friendlyFilter = within(categoryFilter).getByRole('button', {
      name: 'Vriendschappelijk',
    });
    const competitionFilter = within(categoryFilter).getByRole('button', {
      name: 'Competitie',
    });
    expect(competitionFilter.getAttribute('aria-pressed')).toBe('true');
    expect(friendlyFilter.getAttribute('aria-pressed')).toBe('false');
    expect(competitionFilter.hasAttribute('aria-controls')).toBe(false);
    expect(friendlyFilter.hasAttribute('aria-controls')).toBe(false);
    expect(screen.queryByRole('tab')).toBeNull();
    expect(screen.queryByRole('tabpanel')).toBeNull();
    expect(friendlyFilter.className).toContain('duration-150');
    expect(friendlyFilter.className).toContain('motion-reduce:transition-none');
    expect(
      within(scorersSection).queryByRole('button', {
        name: 'Vriendschappelijk',
      }),
    ).toBeNull();
    fireEvent.click(friendlyFilter);
    expect(competitionFilter.getAttribute('aria-pressed')).toBe('false');
    expect(friendlyFilter.getAttribute('aria-pressed')).toBe('true');
    expect(screen.queryByRole('tab')).toBeNull();
    expect(screen.queryByRole('tabpanel')).toBeNull();
    expect(within(scorersSection).getByText('Karel Vermeer')).toBeTruthy();
    expect(
      within(resultsSection).getByText('1 gespeelde wedstrijden'),
    ).toBeTruthy();
    expect(within(resultsSection).getByText('1 (100%)')).toBeTruthy();
    expect(within(resultsSection).getByText('-1')).toBeTruthy();
    expect(
      within(resultsSection).getByLabelText(
        'Vriendschappelijk: 0 winst, 0 gelijkspel, 1 verlies',
      ),
    ).toBeTruthy();
    expect(
      within(minuteSection).getByText('1 doelpunten · 2 tegendoelpunten'),
    ).toBeTruthy();
    expect(within(venuesSection).getByText('Sporthal Meise')).toBeTruthy();
  });

  it('sorts scorers and venues across all columns and handles season changes', () => {
    const players = [
      {
        playerId: 10,
        playerName: 'Jan Janssens',
        shirtNumber: 10,
        appearances: 4,
        goals: 4,
        assists: 1,
        yellowCards: 1,
        redCards: 0,
        ownGoals: 0,
      },
      {
        playerId: 11,
        playerName: 'Piet Peeters',
        shirtNumber: 7,
        appearances: 2,
        goals: 3,
        assists: 3,
        yellowCards: 2,
        redCards: 1,
        ownGoals: 0,
      },
      {
        playerId: 12,
        playerName: 'Bram Bakker',
        shirtNumber: null,
        appearances: 0,
        goals: 0,
        assists: 0,
        yellowCards: 0,
        redCards: 0,
        ownGoals: 0,
      },
    ];
    const venues = [
      {
        venueId: 50,
        venueName: 'Sporthal Kouter',
        matchCount: 3,
        wins: 2,
        draws: 1,
        losses: 0,
        goalsFor: 10,
        goalsAgainst: 4,
        lastPlayedAt: '2026-11-01',
      },
      {
        venueId: 51,
        venueName: 'De Nekker',
        matchCount: 2,
        wins: 0,
        draws: 0,
        losses: 2,
        goalsFor: 2,
        goalsAgainst: 8,
        lastPlayedAt: null,
      },
      {
        venueId: 52,
        venueName: 'Albatros',
        matchCount: 1,
        wins: 1,
        draws: 0,
        losses: 0,
        goalsFor: 5,
        goalsAgainst: 1,
        lastPlayedAt: '2026-10-01',
      },
    ];

    renderStatisticsPage({
      seasons: [
        { id: 1, name: '2026-2027' },
        { id: 2, name: '2025-2026' },
      ],
      selectedSeasonId: '1',
      divisionName: 'JM Silver Liga',
      matchCount: 6,
      team: emptyTeam,
      players,
      playersByCategory: {
        competition: players,
        friendly: [],
      },
      results: {
        competition: {
          matchCount: 6,
          wins: 3,
          draws: 1,
          losses: 2,
          goalsFor: 17,
          goalsAgainst: 13,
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
      venues,
      venuesByCategory: {
        competition: venues,
        friendly: [],
      },
    });

    const scorersSection = screen.getByRole('region', { name: 'Topschutters' });
    act(() => {
      [
        'Wedstr.',
        'Doelpunten',
        'Assists',
        'Totaal',
        'Doelp. gem.',
        'Assist gem.',
        'Totaal gem.',
        'Geel',
        'Rood',
      ].forEach((column) => {
        fireEvent.click(
          within(scorersSection).getByRole('button', { name: column }),
        );
      });
    });
    const afterRedRows = within(scorersSection).getAllByRole('row');
    expect(within(afterRedRows[1]).getByText('Piet Peeters')).toBeTruthy();

    const venuesSection = screen.getByRole('region', { name: 'Zalen' });
    act(() => {
      [
        'Wedstr.',
        'Winst',
        'Gelijk',
        'Verlies',
        'D+',
        'D-',
        'Saldo',
        'Winst %',
        'D+ gem.',
        'D- gem.',
        'Saldo gem.',
        'Laatst',
      ].forEach((column) => {
        fireEvent.click(
          within(venuesSection).getByRole('button', { name: column }),
        );
      });
    });
    const afterLastRows = within(venuesSection).getAllByRole('row');
    expect(within(afterLastRows[1]).getByText('Sporthal Kouter')).toBeTruthy();
    expect(
      within(afterLastRows[afterLastRows.length - 1]).getByText('De Nekker'),
    ).toBeTruthy();

    fireEvent.click(
      within(venuesSection).getByRole('button', { name: 'Laatst' }),
    );
    const afterLastAscRows = within(venuesSection).getAllByRole('row');
    expect(within(afterLastAscRows[1]).getByText('Albatros')).toBeTruthy();

    fireEvent.click(
      within(venuesSection).getByRole('button', { name: 'Winst %' }),
    );
    const afterWinRateRows = within(venuesSection).getAllByRole('row');
    expect(within(afterWinRateRows[1]).getByText('Albatros')).toBeTruthy();

    fireEvent.click(
      within(venuesSection).getByRole('button', { name: 'D+ gem.' }),
    );
    const afterGoalsForAvgRows = within(venuesSection).getAllByRole('row');
    expect(within(afterGoalsForAvgRows[1]).getByText('Albatros')).toBeTruthy();

    fireEvent.click(
      within(venuesSection).getByRole('button', { name: 'D- gem.' }),
    );
    const afterGoalsAgainstAvgRows = within(venuesSection).getAllByRole('row');
    expect(
      within(afterGoalsAgainstAvgRows[1]).getByText('De Nekker'),
    ).toBeTruthy();

    fireEvent.click(
      within(venuesSection).getByRole('button', { name: 'Saldo gem.' }),
    );
    const afterSaldoAvgRows = within(venuesSection).getAllByRole('row');
    expect(within(afterSaldoAvgRows[1]).getByText('Albatros')).toBeTruthy();

    const trigger = screen.getByRole('combobox', { name: 'Kies seizoen' });
    expect(trigger.className).toContain('ease-state-change');
    expect(trigger.className).toContain('motion-reduce:transition-none');
    fireEvent.click(trigger);
    fireEvent.click(screen.getByRole('option', { name: 'Seizoen 2025-2026' }));
    expect(pushMock).toHaveBeenCalledWith('/statistieken/2', { scroll: false });

    fireEvent.click(trigger);
    fireEvent.click(screen.getByRole('option', { name: 'Alle seizoenen' }));
    expect(pushMock).toHaveBeenCalledWith('/statistieken/all', {
      scroll: false,
    });
  });

  it('renders empty state when no match statistics exist', () => {
    renderStatisticsPage(
      {
        seasons: [],
        selectedSeasonId: null,
        divisionName: null,
        matchCount: 0,
        team: emptyTeam,
        players: [],
        playersByCategory: {
          competition: [],
          friendly: [],
        },
        results: {
          competition: {
            matchCount: 0,
            wins: 0,
            draws: 0,
            losses: 0,
            goalsFor: 0,
            goalsAgainst: 0,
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
      },
      [],
    );

    expect(
      screen.getByText(
        'Er zijn momenteel geen wedstrijdstatistieken beschikbaar.',
      ),
    ).toBeTruthy();
    const opponents = screen.getByRole('region', { name: 'Tegenstanders' });
    expect(opponents.id).toBe('tegenstanders');
    expect(
      within(opponents).getByText(
        'Er zijn nog geen uitslagen per tegenstander beschikbaar.',
      ),
    ).toBeTruthy();
  });

  it('renders empty player message when matches exist without player stats', () => {
    renderStatisticsPage({
      seasons: [{ id: 1, name: '2026-2027' }],
      selectedSeasonId: null,
      divisionName: null,
      matchCount: 1,
      team: emptyTeam,
      players: [],
      playersByCategory: {
        competition: [],
        friendly: [],
      },
      results: {
        competition: {
          matchCount: 1,
          wins: 0,
          draws: 0,
          losses: 0,
          goalsFor: 0,
          goalsAgainst: 0,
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
    });

    expect(
      screen.getByText(
        'Geen spelersstatistieken gevonden voor competitiewedstrijden.',
      ),
    ).toBeTruthy();
    expect(
      screen.getByText('Geen zaalstatistieken gevonden voor dit seizoen.'),
    ).toBeTruthy();
    expect(
      screen.queryByRole('region', { name: 'Tijdstip van doelpunten' }),
    ).toBeNull();
  });

  it('navigates when changing season in SeasonSelect', () => {
    render(
      <SeasonSelect
        seasons={[
          { id: 1, name: '2026-2027' },
          { id: 2, name: '2025-2026' },
        ]}
        selectedSeasonId="1"
      />,
    );

    const trigger = screen.getByRole('combobox', { name: 'Kies seizoen' });
    fireEvent.click(trigger);
    fireEvent.click(screen.getByRole('option', { name: 'Seizoen 2025-2026' }));
    expect(pushMock).toHaveBeenCalledWith('/statistieken/2');

    fireEvent.click(trigger);
    fireEvent.click(screen.getByRole('option', { name: 'Alle seizoenen' }));
    expect(pushMock).toHaveBeenCalledWith('/statistieken/all');
  });

  it('formats zero-match venues as 0% and 0.00 averages', () => {
    renderStatisticsPage({
      seasons: [{ id: 1, name: '2026-2027' }],
      selectedSeasonId: '1',
      divisionName: 'JM Silver Liga',
      matchCount: 1,
      team: emptyTeam,
      players: [],
      venues: [
        {
          venueId: 99,
          venueName: 'Lege Zaal',
          matchCount: 0,
          wins: 0,
          draws: 0,
          losses: 0,
          goalsFor: 0,
          goalsAgainst: 0,
          lastPlayedAt: null,
        },
      ],
      venuesByCategory: {
        competition: [
          {
            venueId: 99,
            venueName: 'Lege Zaal',
            matchCount: 0,
            wins: 0,
            draws: 0,
            losses: 0,
            goalsFor: 0,
            goalsAgainst: 0,
            lastPlayedAt: null,
          },
        ],
        friendly: [],
      },
      results: {
        competition: {
          matchCount: 0,
          wins: 0,
          draws: 0,
          losses: 0,
          goalsFor: 0,
          goalsAgainst: 0,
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
      goalMinutesByCategory: { competition: [], friendly: [] },
      playersByCategory: { competition: [], friendly: [] },
    });

    const venuesSection = screen.getByRole('region', { name: 'Zalen' });
    const venueRows = within(venuesSection).getAllByRole('row');
    const cells = within(venueRows[1]).getAllByRole('cell');
    expect(within(cells[8]).getByText('0%')).toBeTruthy();
    expect(within(cells[9]).getByText('0.00')).toBeTruthy();
    expect(within(cells[10]).getByText('0.00')).toBeTruthy();
    expect(within(cells[11]).getByText('0.00')).toBeTruthy();
  });

  it('renders shadcn skeleton loading state', () => {
    const { container } = render(<StatisticsLoadingSkeleton />);

    expect(
      screen.getByRole('status', { name: 'Statistieken laden' }),
    ).toBeTruthy();
    expect(
      container.querySelectorAll('[data-slot="skeleton"]').length,
    ).toBeGreaterThan(0);
  });
});
