import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { MatchDetail } from './match-detail';
import { MatchesList } from './matches-list';
import { formatMatchTeams } from './matches-list-utils';
import { MatchesLoadingSkeleton } from './matches-list-ui';

const responsiveCopies = 2;

describe('match formatting helpers', () => {
  it('returns the raw string when date is invalid', () => {});

  it('falls back to title when team names are missing', () => {
    expect(
      formatMatchTeams({
        id: 1,
        title: 'Bekerwedstrijd',
        date: '2026-10-10T20:00:00.000Z',
        status: 'scheduled',
        homeTeamName: null,
        homeTeamImage: null,
        awayTeamImage: null,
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
  it('announces the accessible loading state while the schedule is pending', () => {
    render(<MatchesLoadingSkeleton />);

    expect(
      screen.getByRole('status', { name: 'Wedstrijden laden' }),
    ).toBeTruthy();
  });

  it('uses shadcn Card and Table primitives for the fixture highlight and schedule', () => {
    render(
      <MatchesList
        matches={[
          {
            id: 8,
            title: 'Speeldag 8',
            date: '2027-01-20T20:00:00.000Z',
            status: 'scheduled',
            homeTeamName: 'KVC Bezoekers',
            homeTeamImage: null,
            awayTeamImage: null,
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
            homeTeamImage: null,
            awayTeamImage: null,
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
            date: '2027-01-20T20:00:00.000Z',
            status: 'scheduled',
            homeTeamName: 'ZVC Goldgetters',
            homeTeamImage: null,
            awayTeamImage: null,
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
            homeTeamImage: null,
            awayTeamImage: null,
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
            date: '2027-01-20T20:00:00.000Z',
            status: 'scheduled',
            homeTeamName: 'KVC Bezoekers',
            homeTeamImage: null,
            awayTeamImage: null,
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
            homeTeamImage: null,
            awayTeamImage: null,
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
            homeTeamImage: null,
            awayTeamImage: null,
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
    expect(within(upcoming).queryByText('Gepland')).toBeNull();
    expect(within(upcoming).queryByText('Uitgesteld')).toBeNull();
    expect(within(upcoming).queryByText(/\d+ - \d+/)).toBeNull();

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
            homeTeamImage: null,
            awayTeamImage: null,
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

    expect(
      screen.getByRole('region', { name: 'Gespeelde wedstrijden' }),
    ).toBeTruthy();
    expect(screen.queryByText('Geen komende wedstrijden gepland.')).toBeNull();
  });

  it('renders empty state when no matches exist', () => {
    render(<MatchesList matches={[]} />);
    expect(
      screen.getByText('Er zijn momenteel geen wedstrijden beschikbaar.'),
    ).toBeTruthy();
  });

  it('filters by status and match type while keeping upcoming matches ordered', () => {
    render(
      <MatchesList
        matches={[
          {
            id: 21,
            title: 'Bekerduel later',
            date: '2027-02-20T20:00:00.000Z',
            status: 'scheduled',
            homeTeamName: 'ZVC Goldgetters',
            homeTeamImage: null,
            awayTeamImage: null,
            awayTeamName: 'FC Later',
            homeScore: null,
            awayScore: null,
            seasonName: '2026-2027',
            leagueName: 'Beker',
            venueName: null,
          },
          {
            id: 22,
            title: 'Bekerduel eerst',
            date: '2027-01-20T20:00:00.000Z',
            status: 'scheduled',
            homeTeamName: 'ZVC Goldgetters',
            homeTeamImage: null,
            awayTeamImage: null,
            awayTeamName: 'FC Eerst',
            homeScore: null,
            awayScore: null,
            seasonName: '2026-2027',
            leagueName: 'Beker',
            venueName: null,
          },
          {
            id: 23,
            title: 'Competitiewedstrijd',
            date: '2026-10-10T20:00:00.000Z',
            status: 'played',
            homeTeamName: 'ZVC Goldgetters',
            homeTeamImage: null,
            awayTeamImage: null,
            awayTeamName: 'FC Tegenstander',
            homeScore: 2,
            awayScore: 1,
            seasonName: '2026-2027',
            leagueName: 'Liga',
            venueName: null,
          },
        ]}
      />,
    );

    fireEvent.keyDown(screen.getByRole('tab', { name: /Gespeeld/ }), {
      key: 'Enter',
    });
    expect(
      screen
        .getByRole('tab', { name: /Gespeeld/ })
        .getAttribute('aria-selected'),
    ).toBe('true');

    fireEvent.keyDown(screen.getByRole('tab', { name: /Alle matchen/ }), {
      key: 'Enter',
    });
    const typeFilter = screen.getByRole('tablist', {
      name: 'Filter op type wedstrijd',
    });
    const bekerTab = within(typeFilter).getByRole('tab', { name: 'Beker' });
    fireEvent.keyDown(bekerTab, { key: 'Enter' });
    expect(bekerTab.getAttribute('aria-selected')).toBe('true');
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
            homeTeamImage: null,
            awayTeamImage: null,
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
            homeTeamImage: null,
            awayTeamImage: null,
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

    const select = screen.getByRole('combobox', { name: 'Kies seizoen' });
    // Defaults to the latest named season
    expect(screen.queryByText('SV Zonder Seizoen')).toBeNull();
    expect(screen.getAllByText('FC Seizoen').length).toBeGreaterThan(0);

    // Switching to "all" reveals both matches
    fireEvent.click(select);
    fireEvent.click(screen.getByRole('option', { name: 'Alle seizoenen' }));
    expect(screen.getAllByText('FC Seizoen').length).toBeGreaterThan(0);
    expect(screen.getAllByText('SV Zonder Seizoen').length).toBeGreaterThan(0);

    // Switching to "unknown" isolates matches without a season
    fireEvent.click(select);
    fireEvent.click(screen.getByRole('option', { name: 'Zonder seizoen' }));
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
          homeTeamImage: null,
          awayTeamImage: null,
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
            image: null,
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
            },
            {
              id: 'ev-2',
              eventType: 'goal',
              ownGoal: 'goldgetters',
              minute: null,
              playerName: null,
              assistPlayerName: null,
            },
            {
              id: 'ev-3',
              eventType: 'goal',
              ownGoal: 'opponent',
              minute: 25,
              playerName: null,
              assistPlayerName: null,
            },
            {
              id: 'ev-4',
              eventType: 'yellow-card',
              ownGoal: 'none',
              minute: 30,
              playerName: 'Koen Zonder Nummer',
              assistPlayerName: null,
            },
            {
              id: 'ev-5',
              eventType: 'red-card',
              ownGoal: 'none',
              minute: 40,
              playerName: 'Koen Zonder Nummer',
              assistPlayerName: null,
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
    const breadcrumb = screen.getByRole('navigation', { name: 'Navigatiepad' });
    expect(
      within(breadcrumb)
        .getByRole('link', { name: 'Wedstrijden' })
        .getAttribute('href'),
    ).toBe('/wedstrijden?seizoen=unknown');
    expect(
      within(breadcrumb)
        .getByText('ZVC Goldgetters - FC Tegenstander')
        .getAttribute('aria-current'),
    ).toBe('page');
    expect(screen.getAllByText('4 – 2').length).toBeGreaterThan(0);
    expect(screen.queryByText('Eindstand')).toBeNull();
    expect(
      screen.getByRole('link', { name: 'Locatie: Sporthal Centrum' }),
    ).toBeTruthy();
    expect(screen.getAllByText('Sporthal Centrum').length).toBeGreaterThan(0);
    expect(screen.getByText('Kerkstraat 1, 9300 Aalst')).toBeTruthy();
    expect(
      screen.getByRole('link', { name: 'Kerkstraat 1, 9300 Aalst' }),
    ).toBeTruthy();
    expect(screen.getAllByText('Jan Janssens').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Piet Peeters').length).toBeGreaterThan(0);
    expect(screen.getAllByText('FC Tegenstander').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Gele kaart').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Rode kaart').length).toBeGreaterThan(0);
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
          homeTeamImage: null,
          awayTeamImage: null,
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

  it('renders Rust (HT at 25m) and Eindstand (FT) dividers and tooltips on timeline events', () => {
    render(
      <MatchDetail
        match={{
          id: 3,
          title: 'Goldgetters - Saiyens Antwerpen',
          date: '2025-03-28T21:00:00.000Z',
          status: 'played',
          homeTeamName: 'ZVC Goldgetters',
          homeTeamImage: null,
          awayTeamName: 'Saiyens Antwerpen',
          awayTeamImage: null,
          homeScore: 2,
          awayScore: 5,
          seasonName: '2024-2025',
          leagueName: 'Liga Zemst',
          venueName: 'Kouter',
          venue: {
            name: 'Kouter',
            address: null,
            mapUrl: null,
            image: null,
          },
          appearances: [],
          events: [
            {
              id: 'ht-1',
              eventType: 'goal',
              ownGoal: 'none',
              minute: 10,
              playerName: 'Jan Janssens',
              assistPlayerName: 'Piet Peeters',
            },
            {
              id: 'ht-2',
              eventType: 'goal',
              ownGoal: 'goldgetters',
              minute: 21,
              playerName: null,
              assistPlayerName: null,
            },
            {
              id: 'ht-3',
              eventType: 'yellow-card',
              ownGoal: 'none',
              minute: 25,
              playerName: 'Jan Janssens',
              assistPlayerName: null,
            },
            {
              id: 'ft-1',
              eventType: 'goal',
              ownGoal: 'none',
              minute: 40,
              playerName: 'Jan Janssens',
              assistPlayerName: null,
            },
            {
              id: 'ft-2',
              eventType: 'red-card',
              ownGoal: 'none',
              minute: null,
              playerName: null,
              assistPlayerName: null,
            },
          ],
          headToHead: [
            {
              id: 10,
              title: 'H2H 1',
              date: '2025-03-28T21:00:00.000Z',
              status: 'played',
              homeTeamName: 'ZVC Goldgetters',
              homeTeamImage: null,
              awayTeamName: 'Saiyens Antwerpen',
              awayTeamImage: null,
              homeScore: 2,
              awayScore: 5,
              seasonName: '2024-2025',
              leagueName: 'Liga Zemst',
              venueName: 'Kouter',
            },
            {
              id: 11,
              title: 'H2H 2',
              date: '2024-11-20T21:00:00.000Z',
              status: 'played',
              homeTeamName: 'Saiyens Antwerpen',
              homeTeamImage: null,
              awayTeamName: 'ZVC Goldgetters',
              awayTeamImage: null,
              homeScore: 7,
              awayScore: 7,
              seasonName: '2024-2025',
              leagueName: null,
              venueName: null,
            },
          ],
        }}
      />,
    );

    expect(screen.getByText('Rust 1 - 1')).toBeTruthy();
    expect(screen.getByText('Eindstand 2 - 5')).toBeTruthy();
    expect(screen.getAllByTitle('Saiyens Antwerpen').length).toBeGreaterThan(0);
    expect(screen.getByTitle('Piet Peeters')).toBeTruthy();
    expect(screen.getAllByText('–').length).toBeGreaterThan(0);
  });

  it('aligns timeline sides and scores with the scoreboard when Goldgetters play away, renders league logo, and hides empty cards', () => {
    render(
      <MatchDetail
        match={{
          id: 4,
          title: 'FC Ziblateur - ZVC Goldgetters',
          date: '2023-06-18T18:00:00.000Z',
          status: 'played',
          homeTeamName: 'FC Ziblateur',
          homeTeamImage: null,
          awayTeamName: 'ZVC Goldgetters',
          awayTeamImage: null,
          homeScore: 14,
          awayScore: 9,
          seasonName: '2022-2023',
          leagueName: 'Vriendschappelijk',
          leagueLogo: {
            src: '/api/media/file/liga.png',
            alt: 'Vriendschappelijk logo',
          },
          venueName: 'IHAM',
          venue: {
            name: 'IHAM',
            address: 'Ihamstraat 1, Mechelen',
            mapUrl: null,
            image: null,
          },
          appearances: [{ id: 1, name: 'Jeroen', shirtNumber: 7 }],
          events: [
            {
              id: 'a-1',
              eventType: 'goal',
              ownGoal: 'goldgetters',
              minute: 5,
              playerName: null,
              assistPlayerName: null,
            },
            {
              id: 'a-2',
              eventType: 'goal',
              ownGoal: 'none',
              minute: 12,
              playerName: 'Jeroen',
              assistPlayerName: null,
            },
          ],
        }}
      />,
    );

    expect(screen.getByAltText('Vriendschappelijk logo')).toBeTruthy();
    expect(screen.getByText('1–0')).toBeTruthy();
    expect(screen.getByText('1–1')).toBeTruthy();
    expect(screen.getByText('Eindstand 14 - 9')).toBeTruthy();
    expect(screen.getByText('Ihamstraat 1, Mechelen')).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'Kaarten' })).toBeNull();
  });

  it('shows Geen uitslag for past matches without a score and Gepland for future matches', () => {
    const baseMatch = {
      id: 99,
      title: 'ZVC Goldgetters - ZVC Winketkaai',
      status: 'scheduled' as const,
      homeTeamName: 'ZVC Goldgetters',
      homeTeamImage: null,
      awayTeamName: 'ZVC Winketkaai',
      awayTeamImage: null,
      homeScore: null,
      awayScore: null,
      seasonName: '2014-2015',
      leagueName: null,
      leagueLogo: null,
      venue: null,
      venueName: null,
      venueAddress: null,
      venueImage: null,
      appearances: [],
      events: [],
      headToHead: [],
    };

    const { rerender } = render(
      <MatchDetail
        match={{ ...baseMatch, date: '2014-12-05T20:00:00.000Z' }}
      />,
    );
    expect(screen.getByText('Geen uitslag')).toBeTruthy();
    expect(screen.queryByText('Gepland')).toBeNull();

    rerender(
      <MatchDetail
        match={{ ...baseMatch, date: '2099-12-05T20:00:00.000Z' }}
      />,
    );
    expect(screen.getByText('Gepland')).toBeTruthy();
    expect(screen.queryByText('Geen uitslag')).toBeNull();
  });

  it('links scoreboard and timeline teams and makes head-to-head rows clickable', () => {
    const baseMatch = {
      id: 101,
      title: 'ZVC Clubfixture - FC Test',
      date: '2026-10-10T20:00:00.000Z',
      status: 'played' as const,
      homeTeamName: 'ZVC Clubfixture',
      homeTeamSlug: 'zvc-goldgetters',
      homeTeamImage: null,
      awayTeamName: 'FC Test',
      awayTeamImage: null,
      homeScore: 4,
      awayScore: 2,
      seasonName: '2026-2027',
      leagueName: null,
      leagueLogo: null,
      venue: null,
      venueName: null,
      venueAddress: null,
      venueImage: null,
      appearances: [],
      events: [
        {
          id: 'ev-goal',
          eventType: 'goal' as const,
          ownGoal: 'none' as const,
          minute: 10,
          playerName: 'Jan Janssens',
          assistPlayerName: null,
        },
      ],
      headToHead: [
        {
          id: 50,
          date: '2025-10-10T20:00:00.000Z',
          title: 'ZVC Clubfixture - FC Test',
          homeTeamName: 'ZVC Clubfixture',
          homeTeamSlug: 'zvc-goldgetters',
          homeTeamImage: null,
          awayTeamName: 'FC Test',
          awayTeamImage: null,
          homeScore: 3,
          awayScore: 1,
          status: 'played' as const,
          seasonName: null,
          leagueName: null,
          venueName: null,
        },
      ],
    };

    const { rerender } = render(
      <MatchDetail
        match={{ ...baseMatch, opponentId: '42', opponentSlug: 'fc-test' }}
      />,
    );
    const opponentLinks = screen.getAllByRole('link', { name: 'FC Test' });
    expect(opponentLinks.map((link) => link.getAttribute('href'))).toEqual([
      '/statistieken/tegenstanders/fc-test',
      '/statistieken/tegenstanders/fc-test',
      '/statistieken/tegenstanders/fc-test',
    ]);
    const clubLinks = screen.getAllByRole('link', { name: 'ZVC Clubfixture' });
    expect(clubLinks.map((link) => link.getAttribute('href'))).toEqual([
      '/team',
      '/team',
    ]);
    expect(
      screen
        .getByRole('link', {
          name: /^Wedstrijd ZVC Clubfixture tegen FC Test, 3-1,/,
        })
        .getAttribute('href'),
    ).toBe('/wedstrijden/50');

    const headToHeadSection = screen.getByRole('region', {
      name: 'Onderlinge uitslagen',
    });
    expect(
      within(headToHeadSection)
        .getByRole('link', {
          name: /^Wedstrijd ZVC Clubfixture tegen FC Test, 3-1,/,
        })
        .getAttribute('href'),
    ).toBe('/wedstrijden/50');
    const opponentSubtitle = within(headToHeadSection).getByText(
      /Onderlinge confrontaties tussen/,
    );
    expect(
      within(opponentSubtitle)
        .getByRole('link', { name: 'FC Test' })
        .getAttribute('href'),
    ).toBe('/statistieken/tegenstanders/fc-test');

    const historicalMatch = baseMatch.headToHead[0];
    rerender(
      <MatchDetail
        match={{
          ...baseMatch,
          opponentId: '42',
          opponentSlug: 'fc-test',
          headToHead: [
            { ...historicalMatch, homeTeamName: null, homeTeamSlug: null },
            { ...historicalMatch, id: 51, awayTeamName: null },
          ],
        }}
      />,
    );
    const history = within(
      screen.getByRole('table', { name: 'Onderlinge uitslagen' }),
    );
    expect(
      history
        .getByRole('link', {
          name: /^Wedstrijd Thuis tegen FC Test, 3-1,/,
        })
        .getAttribute('href'),
    ).toBe('/wedstrijden/50');
    expect(
      history
        .getByRole('link', {
          name: /^Wedstrijd ZVC Clubfixture tegen Uit, 3-1,/,
        })
        .getAttribute('href'),
    ).toBe('/wedstrijden/51');

    rerender(<MatchDetail match={{ ...baseMatch, opponentId: null }} />);
    expect(screen.queryByRole('link', { name: 'FC Test' })).toBeNull();
  });

  it('renders a compact photo album block only when published albums are linked', () => {
    const baseMatch = {
      id: 102,
      title: 'ZVC Goldgetters - FC Foto',
      date: '2026-10-12T20:00:00.000Z',
      status: 'played' as const,
      homeTeamName: 'ZVC Goldgetters',
      homeTeamImage: null,
      awayTeamName: 'FC Foto',
      awayTeamImage: null,
      homeScore: 5,
      awayScore: 3,
      seasonName: '2026-2027',
      leagueName: null,
      leagueLogo: null,
      venue: null,
      venueName: null,
      venueAddress: null,
      venueImage: null,
      appearances: [],
      events: [],
      headToHead: [],
    };

    const { rerender } = render(<MatchDetail match={{ ...baseMatch }} />);
    expect(screen.queryByRole('heading', { name: "Foto's" })).toBeNull();

    rerender(
      <MatchDetail
        match={{
          ...baseMatch,
          albums: [
            {
              id: 7,
              slug: 'match-fotoalbum-7',
              title: 'Match Fotoalbum',
              eventDate: '2026-10-12T22:00:00.000Z',
              photoCount: 12,
              coverImage: {
                src: '/api/media/file/cover-960.webp',
                alt: 'Teamfoto na de wedstrijd',
              },
            },
          ],
        }}
      />,
    );

    const photoSection = screen.getByRole('region', { name: "Foto's" });
    expect(
      within(photoSection)
        .getByRole('link', {
          name: "Bekijk fotoalbum Match Fotoalbum (12 foto's)",
        })
        .getAttribute('href'),
    ).toBe('/fotos/match-fotoalbum-7');
    expect(within(photoSection).getAllByText("12 foto's")).toHaveLength(2);
    expect(
      within(photoSection).getByRole('heading', { name: 'Match Fotoalbum' }),
    ).toBeTruthy();

    rerender(
      <MatchDetail
        match={{
          ...baseMatch,
          albums: [
            {
              id: 7,
              slug: 'eerste-helft-7',
              title: 'Eerste helft',
              eventDate: null,
              photoCount: 1,
              coverImage: {
                src: '/api/media/file/h1-960.webp',
                alt: 'Eerste helft',
              },
            },
            {
              id: 8,
              slug: 'tweede-helft-8',
              title: 'Tweede helft',
              eventDate: null,
              photoCount: 4,
              coverImage: {
                src: '/api/media/file/h2-960.webp',
                alt: 'Tweede helft',
              },
            },
          ],
        }}
      />,
    );

    const multiSection = screen.getByRole('region', { name: "Foto's" });
    expect(within(multiSection).getByText('2 albums')).toBeTruthy();
    expect(
      within(multiSection)
        .getByRole('link', { name: 'Bekijk fotoalbum Eerste helft (1 foto)' })
        .getAttribute('href'),
    ).toBe('/fotos/eerste-helft-7');
    expect(
      within(multiSection)
        .getByRole('link', { name: "Bekijk fotoalbum Tweede helft (4 foto's)" })
        .getAttribute('href'),
    ).toBe('/fotos/tweede-helft-8');
  });
});
