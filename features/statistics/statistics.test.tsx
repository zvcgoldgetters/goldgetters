import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { StatisticsView } from './statistics-view';

describe('StatisticsView', () => {
  it('renders team totals, season filter links, and player statistics table', () => {
    render(
      <StatisticsView
        data={{
          seasons: [{ id: 1, name: '2026-2027' }],
          selectedSeasonId: '1',
          matchCount: 2,
          team: {
            goals: 5,
            assists: 4,
            ownGoalsFor: 1,
            ownGoalsAgainst: 0,
            totalGoalsFor: 6,
            yellowCards: 2,
            redCards: 1,
          },
          players: [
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
              yellowCards: 1,
              redCards: 1,
              ownGoals: 0,
            },
          ],
        }}
      />,
    );

    expect(
      screen.getByRole('heading', { name: 'Statistieken', level: 1 }),
    ).toBeTruthy();

    const filterNav = screen.getByRole('navigation', {
      name: 'Seizoensfilter',
    });
    expect(within(filterNav).getByText('Alle seizoenen')).toBeTruthy();
    expect(within(filterNav).getByText('2026-2027')).toBeTruthy();

    const teamTotals = screen.getByRole('region', { name: 'Ploegtotalen' });
    expect(within(teamTotals).getByText('6')).toBeTruthy();
    expect(within(teamTotals).getByText('4')).toBeTruthy();

    const playerStats = screen.getByRole('region', {
      name: 'Spelersstatistieken',
    });
    expect(within(playerStats).getByText('Jan Janssens')).toBeTruthy();
    expect(within(playerStats).getByText('#10')).toBeTruthy();
    expect(within(playerStats).getByText('Piet Peeters')).toBeTruthy();
  });

  it('renders empty state when no match statistics exist', () => {
    render(
      <StatisticsView
        data={{
          seasons: [],
          selectedSeasonId: null,
          matchCount: 0,
          team: {
            goals: 0,
            assists: 0,
            ownGoalsFor: 0,
            ownGoalsAgainst: 0,
            totalGoalsFor: 0,
            yellowCards: 0,
            redCards: 0,
          },
          players: [],
        }}
      />,
    );

    expect(
      screen.getByText(
        'Er zijn momenteel geen wedstrijdstatistieken beschikbaar.',
      ),
    ).toBeTruthy();
  });

  it('renders empty player message when matches exist without player stats', () => {
    render(
      <StatisticsView
        data={{
          seasons: [{ id: 1, name: '2026-2027' }],
          selectedSeasonId: null,
          matchCount: 1,
          team: {
            goals: 0,
            assists: 0,
            ownGoalsFor: 0,
            ownGoalsAgainst: 0,
            totalGoalsFor: 0,
            yellowCards: 0,
            redCards: 0,
          },
          players: [],
        }}
      />,
    );

    expect(
      screen.getByText('Geen spelersstatistieken gevonden voor deze selectie.'),
    ).toBeTruthy();
  });
});
