import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { MatchDetail } from './match-detail';
import { formatMatchDate, formatMatchTeams, MatchesList } from './matches-list';

const responsiveCopies = 2;

describe('match formatting helpers', () => {
  it('returns the raw string when date is invalid', () => {
    expect(formatMatchDate('not-a-date')).toBe('not-a-date');
  });

  it('falls back to title when team names are missing', () => {
    expect(
      formatMatchTeams({
        id: 1,
        title: 'Bekerwedstrijd',
        date: '2026-10-10T20:00:00.000Z',
        status: 'scheduled',
        homeTeamName: null,
        awayTeamName: null,
        homeScore: null,
        awayScore: null,
        seasonName: null,
        leagueName: null,
        venueName: null,
      }),
    ).toBe('Bekerwedstrijd');
  });
});

describe('MatchesList', () => {
  it('uses shadcn Card and Table primitives for the fixture highlight and schedule', () => {
    render(
      <MatchesList
        matches={[
          {
            id: 8,
            title: 'Speeldag 8',
            date: '2026-12-20T20:00:00.000Z',
            status: 'scheduled',
            homeTeamName: 'KVC Bezoekers',
            awayTeamName: 'ZVC Goldgetters',
            homeScore: null,
            awayScore: null,
            seasonName: '2026-2027',
            leagueName: 'JM Silver Liga',
            venueName: 'Sporthal Noord',
          },
        ]}
      />,
    );

    expect(screen.getByText('Volgende wedstrijd')).toBeTruthy();
    expect(
      screen.getByRole('table', { name: 'Komende wedstrijden' }),
    ).toBeTruthy();
    expect(document.querySelector('[data-slot="card"]')).toBeTruthy();
    expect(document.querySelector('[data-slot="table"]')).toBeTruthy();
    expect(screen.getByText('JM Silver Liga')).toBeTruthy();
    expect(screen.getAllByText('Sporthal Noord').length).toBeGreaterThan(0);
    expect(screen.getByText('Uitwedstrijd')).toBeTruthy();
  });

  it('never picks a past-season Training entry as Volgende wedstrijd', () => {
    render(
      <MatchesList
        matches={[
          {
            id: 99,
            title: 'Training',
            date: '2011-04-03T18:00:00.000Z',
            status: 'scheduled',
            homeTeamName: 'ZVC Goldgetters',
            awayTeamName: null,
            homeScore: null,
            awayScore: null,
            seasonName: '2010-2011',
            leagueName: null,
            venueName: null,
          },
          {
            id: 100,
            title: 'Speeldag 12',
            date: '2026-12-20T20:00:00.000Z',
            status: 'scheduled',
            homeTeamName: 'ZVC Goldgetters',
            awayTeamName: 'FC Test',
            homeScore: null,
            awayScore: null,
            seasonName: '2026-2027',
            leagueName: 'Competitie',
            venueName: 'Thuiszaal',
          },
        ]}
      />,
    );

    const hero = screen.getByRole('region', { name: 'Volgende wedstrijd' });
    expect(within(hero).getByText('FC Test')).toBeTruthy();
    expect(within(hero).queryByText('Training')).toBeNull();
    expect(within(hero).getByText('Thuiswedstrijd')).toBeTruthy();
  });

  it('renders upcoming, postponed, played, and cancelled matches', () => {
    render(
      <MatchesList
        matches={[
          {
            id: 1,
            title: 'Speeldag 1',
            date: '2026-10-10T20:00:00.000Z',
            status: 'played',
            homeTeamName: 'ZVC Goldgetters',
            awayTeamName: 'FC Tegenstander',
            homeScore: 5,
            awayScore: 3,
            seasonName: '2026-2027',
            leagueName: 'Reeks A',
            venueName: 'Sporthal Centrum',
          },
          {
            id: 2,
            title: 'Speeldag 2',
            date: '2026-12-20T20:00:00.000Z',
            status: 'scheduled',
            homeTeamName: 'KVC Bezoekers',
            awayTeamName: 'ZVC Goldgetters',
            homeScore: null,
            awayScore: null,
            seasonName: '2026-2027',
            leagueName: 'Reeks A',
            venueName: 'Sporthal Noord',
          },
          {
            id: 3,
            title: 'Speeldag 3',
            date: '2026-12-27T20:00:00.000Z',
            status: 'postponed',
            homeTeamName: 'ZVC Goldgetters',
            awayTeamName: 'SK Later',
            homeScore: null,
            awayScore: null,
            seasonName: null,
            leagueName: null,
            venueName: null,
          },
          {
            id: 4,
            title: 'Vriendschappelijk',
            date: '2026-09-01T20:00:00.000Z',
            status: 'cancelled',
            homeTeamName: null,
            awayTeamName: null,
            homeScore: null,
            awayScore: null,
            seasonName: null,
            leagueName: null,
            venueName: null,
          },
        ]}
      />,
    );

    expect(
      screen.getByRole('heading', {
        name: 'Wedstrijden & Kalender.',
        level: 1,
      }),
    ).toBeTruthy();

    const upcoming = screen.getByRole('region', {
      name: 'Komende wedstrijden',
    });
    expect(
      within(upcoming).getAllByText('KVC Bezoekers').length,
    ).toBeGreaterThan(0);
    expect(within(upcoming).getAllByText('Gepland').length).toBeGreaterThan(0);

    const past = screen.getByRole('region', {
      name: 'Gespeelde wedstrijden',
    });
    expect(within(past).getAllByText('5 - 3')).toHaveLength(responsiveCopies);
    expect(within(past).getAllByText('W')).toHaveLength(responsiveCopies);
  });

  it('renders empty group messages when only one group has matches', () => {
    render(
      <MatchesList
        matches={[
          {
            id: 1,
            title: 'Speeldag 1',
            date: '2026-10-10T20:00:00.000Z',
            status: 'played',
            homeTeamName: 'ZVC Goldgetters',
            awayTeamName: 'FC Tegenstander',
            homeScore: 2,
            awayScore: 1,
            seasonName: null,
            leagueName: null,
            venueName: null,
          },
        ]}
      />,
    );

    expect(screen.getByText('Geen komende wedstrijden gepland.')).toBeTruthy();
  });

  it('renders empty state when no matches exist', () => {
    render(<MatchesList matches={[]} />);
    expect(
      screen.getByText('Er zijn momenteel geen wedstrijden beschikbaar.'),
    ).toBeTruthy();
  });

  it('keeps matches without a season reachable through all and unknown season options', () => {
    render(
      <MatchesList
        matches={[
          {
            id: 10,
            title: 'Competitieduel',
            date: '2026-10-10T20:00:00.000Z',
            status: 'played',
            homeTeamName: 'ZVC Goldgetters',
            awayTeamName: 'FC Seizoen',
            homeScore: 3,
            awayScore: 1,
            seasonName: '2026-2027',
            leagueName: 'Reeks A',
            venueName: null,
          },
          {
            id: 11,
            title: 'Losse match',
            date: '2026-11-12T20:00:00.000Z',
            status: 'played',
            homeTeamName: 'ZVC Goldgetters',
            awayTeamName: 'SV Zonder Seizoen',
            homeScore: 2,
            awayScore: 2,
            seasonName: null,
            leagueName: null,
            venueName: null,
          },
        ]}
      />,
    );

    const select = screen.getByLabelText('Kies seizoen');
    // Defaults to the latest named season
    expect(screen.queryByText('SV Zonder Seizoen')).toBeNull();
    expect(screen.getAllByText('FC Seizoen').length).toBeGreaterThan(0);

    // Switching to "all" reveals both matches
    fireEvent.change(select, { target: { value: 'all' } });
    expect(screen.getAllByText('FC Seizoen').length).toBeGreaterThan(0);
    expect(screen.getAllByText('SV Zonder Seizoen').length).toBeGreaterThan(0);

    // Switching to "unknown" isolates matches without a season
    fireEvent.change(select, { target: { value: 'unknown' } });
    expect(screen.queryByText('FC Seizoen')).toBeNull();
    expect(screen.getAllByText('SV Zonder Seizoen').length).toBeGreaterThan(0);
  });
});

describe('MatchDetail', () => {
  it('renders venue, appearances, and all match event variants', () => {
    render(
      <MatchDetail
        match={{
          id: 1,
          title: 'Speeldag 1',
          date: '2026-10-10T20:00:00.000Z',
          status: 'played',
          homeTeamName: 'ZVC Goldgetters',
          awayTeamName: 'FC Tegenstander',
          homeScore: 4,
          awayScore: 2,
          seasonName: '2026-2027',
          leagueName: 'Reeks A',
          venueName: 'Sporthal Centrum',
          venue: {
            name: 'Sporthal Centrum',
            address: 'Kerkstraat 1, 9300 Aalst',
            mapUrl: 'https://maps.example.test/sporthal',
          },
          appearances: [
            { id: 10, name: 'Jan Janssens', shirtNumber: 10 },
            { id: 11, name: 'Koen Zonder Nummer', shirtNumber: null },
          ],
          events: [
            {
              id: 'ev-1',
              eventType: 'goal',
              ownGoal: 'none',
              minute: 12,
              playerName: 'Jan Janssens',
              assistPlayerName: 'Piet Peeters',
              notes: 'Mooi schot',
            },
            {
              id: 'ev-2',
              eventType: 'goal',
              ownGoal: 'goldgetters',
              minute: null,
              playerName: null,
              assistPlayerName: null,
              notes: null,
            },
            {
              id: 'ev-3',
              eventType: 'goal',
              ownGoal: 'opponent',
              minute: 25,
              playerName: null,
              assistPlayerName: null,
              notes: null,
            },
            {
              id: 'ev-4',
              eventType: 'yellow-card',
              ownGoal: 'none',
              minute: 30,
              playerName: 'Koen Zonder Nummer',
              assistPlayerName: null,
              notes: null,
            },
            {
              id: 'ev-5',
              eventType: 'red-card',
              ownGoal: 'none',
              minute: 40,
              playerName: 'Koen Zonder Nummer',
              assistPlayerName: null,
              notes: null,
            },
          ],
        }}
      />,
    );

    expect(
      screen.getByRole('heading', {
        name: 'ZVC Goldgetters - FC Tegenstander',
        level: 1,
      }),
    ).toBeTruthy();
    expect(screen.getByText('Uitslag: 4 - 2')).toBeTruthy();
    expect(screen.getByText('Sporthal Centrum')).toBeTruthy();
    expect(screen.getByText('Kerkstraat 1, 9300 Aalst')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Bekijk op kaart' })).toBeTruthy();
    expect(screen.getByText('Assist: Piet Peeters')).toBeTruthy();
    expect(screen.getByText('Mooi schot')).toBeTruthy();
    expect(
      screen.getByText('Doelpunt (eigen doelpunt Goldgetters)'),
    ).toBeTruthy();
    expect(
      screen.getByText('Doelpunt (eigen doelpunt tegenstander)'),
    ).toBeTruthy();
    expect(screen.getByText('Gele kaart')).toBeTruthy();
    expect(screen.getByText('Rode kaart')).toBeTruthy();
  });

  it('renders empty appearances, empty events, and omits missing optional metadata', () => {
    render(
      <MatchDetail
        match={{
          id: 2,
          title: 'Bekerduel',
          date: '2026-11-01T20:00:00.000Z',
          status: 'scheduled',
          homeTeamName: null,
          awayTeamName: null,
          homeScore: null,
          awayScore: null,
          seasonName: null,
          leagueName: null,
          venueName: null,
          venue: null,
          appearances: [],
          events: [],
        }}
      />,
    );

    expect(
      screen.getByRole('heading', { name: 'Bekerduel', level: 1 }),
    ).toBeTruthy();
    expect(screen.getByText('Geen opstelling beschikbaar.')).toBeTruthy();
    expect(
      screen.getByText('Geen wedstrijdgebeurtenissen geregistreerd.'),
    ).toBeTruthy();
    expect(screen.queryByText(/Uitslag:/)).toBeNull();
  });
});
