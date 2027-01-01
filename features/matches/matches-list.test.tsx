import { isGoldgettersTeam } from '@/lib/matches';
import { getTeamInitials } from '@/lib/text-formatting';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { PublicMatchSummary } from './data';
import { MatchesList } from './matches-list';
import { MatchesLoadingSkeleton } from './matches-list-ui';
import {
  classifyMatchType,
  computeOutcome,
  formatMatchTeams,
  getMatchTypeTone,
  getVenueMapUrl,
  isTrainingOrPlaceholder,
} from './matches-list-utils';

const responsiveCopies = 2;
const baseMatch: PublicMatchSummary = {
  id: 1,
  title: 'Speeldag 1',
  date: '2026-10-10T20:00:00.000Z',
  status: 'scheduled',
  homeTeamName: 'ZVC Goldgetters',
  homeTeamImage: null,
  awayTeamName: 'FC Tegenstander',
  awayTeamImage: null,
  homeScore: null,
  awayScore: null,
  seasonName: '2026-2027',
  leagueName: 'Reeks A',
  venueName: null,
};

describe('match list helpers', () => {
  it('classifies match types and returns matching badge tones', () => {
    expect(classifyMatchType(baseMatch)).toBe('Competitie');
    expect(classifyMatchType({ ...baseMatch, title: 'Bekerfinale' })).toBe(
      'Beker',
    );
    expect(classifyMatchType({ ...baseMatch, title: 'League Cup duel' })).toBe(
      'Beker',
    );
    expect(
      classifyMatchType({
        ...baseMatch,
        title: 'Vriendschappelijk duel',
      }),
    ).toBe('Vriendschappelijk');
    expect(classifyMatchType({ ...baseMatch, title: 'Oefenwedstrijd' })).toBe(
      'Vriendschappelijk',
    );
    expect(getMatchTypeTone('Beker')).toBe('gold');
    expect(getMatchTypeTone('Vriendschappelijk')).toBe('subtle');
    expect(getMatchTypeTone('Competitie')).toBe('subtle');
  });

  it('derives team initials and venue map links', () => {
    expect(getTeamInitials(null)).toBe('?');
    expect(getTeamInitials('ZVC Goldgetters')).toBe('ZG');
    expect(getTeamInitials('Aalst')).toBe('AA');
    expect(isGoldgettersTeam(null)).toBe(false);
    expect(isGoldgettersTeam('ZVC Goldgetters')).toBe(true);
    expect(getVenueMapUrl({ mapUrl: 'https://maps.example.test/venue' })).toBe(
      'https://maps.example.test/venue',
    );
    expect(getVenueMapUrl({ address: 'Kerkstraat 1, Aalst' })).toBe(
      'https://www.google.com/maps/search/?api=1&query=Kerkstraat%201%2C%20Aalst',
    );
    expect(getVenueMapUrl({ address: '   ' })).toBeNull();
    expect(getVenueMapUrl({})).toBeNull();
  });

  it('computes outcomes for home and away Goldgetters fixtures', () => {
    expect(computeOutcome(baseMatch)).toBeNull();
    expect(
      computeOutcome({
        ...baseMatch,
        homeScore: 2,
        awayScore: 2,
      }),
    ).toBe('G');
    expect(
      computeOutcome({
        ...baseMatch,
        homeScore: 3,
        awayScore: 1,
      }),
    ).toBe('W');
    expect(
      computeOutcome({
        ...baseMatch,
        homeScore: 1,
        awayScore: 3,
      }),
    ).toBe('V');
    expect(
      computeOutcome({
        ...baseMatch,
        homeTeamName: 'FC Thuis',
        awayTeamName: 'ZVC Goldgetters',
        homeScore: 1,
        awayScore: 3,
      }),
    ).toBe('W');
    expect(
      computeOutcome({
        ...baseMatch,
        homeTeamName: 'FC Thuis',
        awayTeamName: 'FC Uit',
        homeScore: 1,
        awayScore: 3,
      }),
    ).toBeNull();
  });

  it('detects training and placeholder fixtures', () => {
    expect(isTrainingOrPlaceholder(baseMatch)).toBe(false);
    expect(
      isTrainingOrPlaceholder({ ...baseMatch, title: 'Training dinsdag' }),
    ).toBe(true);
    expect(isTrainingOrPlaceholder({ ...baseMatch, awayTeamName: null })).toBe(
      true,
    );
    expect(
      isTrainingOrPlaceholder({
        ...baseMatch,
        homeTeamName: '?',
        awayTeamName: '?',
      }),
    ).toBe(true);
  });
});

describe('match formatting helpers', () => {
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
            seasonId: null,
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

    fireEvent.pointerDown(screen.getByRole('button', { name: /Agenda/i }), {
      button: 0,
      ctrlKey: false,
    });
    expect(
      screen
        .getByRole('menuitem', { name: 'Download .ics' })
        .getAttribute('href'),
    ).toBe('/wedstrijden/kalender.ics');
    expect(
      screen
        .getByRole('menuitem', { name: 'Apple Calendar' })
        .getAttribute('href'),
    ).toBe('webcal://goldgetters.be/wedstrijden/kalender.ics');
    expect(
      screen
        .getByRole('menuitem', { name: /Google Calendar/i })
        .getAttribute('href'),
    ).toContain(
      encodeURIComponent('webcal://goldgetters.be/wedstrijden/kalender.ics'),
    );
  });

  it('renders archived-season summaries, league logos, venue cards, and away venues', () => {
    render(
      <MatchesList
        matches={[
          {
            id: 31,
            title: 'Bekerfinale',
            date: '2024-05-01T18:00:00.000Z',
            status: 'played',
            homeTeamName: 'ZVC Goldgetters',
            homeTeamImage: {
              src: '/images/team-home.webp',
              alt: 'Teamlogo Goldgetters',
            },
            awayTeamName: 'FC Oud',
            awayTeamImage: {
              src: '/images/team-away.webp',
              alt: 'Teamlogo FC Oud',
            },
            homeScore: 2,
            awayScore: 2,
            seasonId: '2023-2024',
            seasonName: '2023-2024',
            leagueName: 'Beker van Vlaanderen',
            leagueLogo: {
              src: '/images/beker-logo.webp',
              alt: 'Beker van Vlaanderen logo',
            },
            venueName: 'Sporthal Zuid',
            venueAddress: 'Zuidstraat 5, Aalst',
            venueMapUrl: 'https://maps.example.test/zuid',
            venueImage: {
              src: '/images/sporthal-zuid.webp',
              alt: 'Sporthal Zuid',
            },
          },
          {
            id: 32,
            title: 'Oefenmatch',
            date: '2024-04-01T18:00:00.000Z',
            status: 'played',
            homeTeamName: 'FC Oud',
            homeTeamImage: null,
            awayTeamName: 'ZVC Goldgetters',
            awayTeamImage: null,
            homeScore: 4,
            awayScore: 1,
            seasonId: '2023-2024',
            seasonName: '2023-2024',
            leagueName: 'Beker van Vlaanderen',
            leagueLogo: null,
            venueName: 'Sporthal Noord',
            venueAddress: null,
            venueMapUrl: 'https://maps.example.test/noord',
            venueImage: null,
          },
          {
            id: 33,
            title: 'Compitiematch',
            date: '2023-11-01T18:00:00.000Z',
            status: 'played',
            homeTeamName: 'ZVC Goldgetters',
            homeTeamImage: null,
            awayTeamName: 'FC Verlies',
            awayTeamImage: null,
            homeScore: 0,
            awayScore: 1,
            seasonId: '2023-2024',
            seasonName: '2023-2024',
            leagueName: null,
            leagueLogo: null,
            venueName: null,
            venueAddress: null,
            venueMapUrl: null,
            venueImage: null,
          },
        ]}
      />,
    );

    expect(
      screen.getByRole('region', { name: 'Afgesloten seizoen' }),
    ).toBeTruthy();
    expect(screen.getAllByText('Seizoen 2023-2024').length).toBeGreaterThan(0);
    expect(
      screen.getAllByAltText('Beker van Vlaanderen logo').length,
    ).toBeGreaterThan(0);
    expect(
      screen.getByRole('link', { name: 'Zuidstraat 5, Aalst' }),
    ).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Bekijk op kaart' })).toBeTruthy();
    expect(screen.getAllByText('Sporthal Zuid').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Sporthal Noord').length).toBeGreaterThan(0);
    expect(screen.getByText('Thuisbasis')).toBeTruthy();
    expect(screen.getByText('Uitzaal')).toBeTruthy();
    const venuesSection = screen.getByRole('region', {
      name: 'Zalen & Sporthallen',
    });
    const venueCardContents = venuesSection.querySelectorAll(
      '[data-slot="card-content"]',
    );
    expect(venueCardContents.length).toBe(responsiveCopies);
    venueCardContents.forEach((content) => {
      expect(content.className).toContain('p-5');
      expect(content.className).toContain('sm:p-6');
      expect(content.className).not.toContain('pt-0');
    });
    expect(screen.getAllByText('G').length).toBeGreaterThanOrEqual(
      responsiveCopies,
    );
    expect(screen.getAllByText('V').length).toBeGreaterThanOrEqual(
      responsiveCopies,
    );
  });

  it('filters friendlies and supports map-only venue rows', () => {
    render(
      <MatchesList
        matches={[
          {
            id: 41,
            title: 'Vriendschappelijk toernooi',
            date: '2027-02-01T18:00:00.000Z',
            status: 'scheduled',
            homeTeamName: 'ZVC Goldgetters',
            homeTeamImage: null,
            awayTeamName: 'FC Vriend',
            awayTeamImage: null,
            homeScore: null,
            awayScore: null,
            seasonName: '2026-2027',
            leagueName: null,
            venueName: 'Sporthal Map',
            venueAddress: null,
            venueMapUrl: 'https://maps.example.test/map-only',
            venueImage: null,
          },
        ]}
      />,
    );

    const typeFilter = screen.getByRole('tablist', {
      name: 'Filter op type wedstrijd',
    });
    fireEvent.keyDown(
      within(typeFilter).getByRole('tab', { name: 'Vriendschappelijk' }),
      { key: 'Enter' },
    );
    expect(
      within(typeFilter)
        .getByRole('tab', { name: 'Vriendschappelijk' })
        .getAttribute('aria-selected'),
    ).toBe('true');
    expect(screen.getByRole('link', { name: 'Bekijk op kaart' })).toBeTruthy();
  });

  it('keeps match rows as single links and gives the upcoming banner separate actions', () => {
    render(
      <MatchesList
        matches={[
          {
            id: 51,
            title: 'Komende topper',
            date: '2027-03-01T19:00:00.000Z',
            status: 'scheduled',
            homeTeamId: '1',
            homeTeamSlug: 'zvc-goldgetters',
            homeTeamName: 'ZVC Goldgetters',
            homeTeamImage: null,
            awayTeamId: '9',
            awayTeamSlug: 'fc-opkomst',
            awayTeamName: 'FC Opkomst',
            awayTeamImage: null,
            homeScore: null,
            awayScore: null,
            seasonName: '2026-2027',
            leagueName: 'Competitie',
            venueName: 'Sporthal Oost',
          },
          {
            id: 52,
            title: 'Gespeelde topper',
            date: '2026-10-01T19:00:00.000Z',
            status: 'played',
            homeTeamId: '9',
            homeTeamSlug: 'fc-opkomst',
            homeTeamName: 'FC Opkomst',
            homeTeamImage: null,
            awayTeamId: '1',
            awayTeamSlug: 'zvc-goldgetters',
            awayTeamName: 'ZVC Goldgetters',
            awayTeamImage: null,
            homeScore: 2,
            awayScore: 5,
            seasonName: '2026-2027',
            leagueName: 'Competitie',
            venueName: 'Sporthal Oost',
          },
        ]}
      />,
    );

    expect(document.querySelector('a a')).toBeNull();
    const playedMatchLinks = screen.getAllByRole('link', {
      name: /^Wedstrijd FC Opkomst - ZVC Goldgetters op /,
    });
    expect(playedMatchLinks.length).toBeGreaterThan(0);
    playedMatchLinks.forEach((link) => {
      expect(link.getAttribute('href')).toBe(
        '/wedstrijden/52?seizoen=2026-2027',
      );
      expect(link.className).toContain('focus-visible:outline-primary');
      expect(link.className).not.toContain('focus-visible:outline-ring');
      expect(link.textContent).toContain('2 - 5');
    });
    const upcomingMatchLinks = screen.getAllByRole('link', {
      name: /^Wedstrijd ZVC Goldgetters - FC Opkomst op /,
    });
    expect(upcomingMatchLinks.length).toBeGreaterThan(0);
    upcomingMatchLinks.forEach((link) => {
      expect(link.getAttribute('href')).toBe(
        '/wedstrijden/51?seizoen=2026-2027',
      );
      expect(link.className).toContain('focus-visible:outline-primary');
      expect(link.className).not.toContain('focus-visible:outline-ring');
    });
    const upcomingBanner = screen.getByRole('region', {
      name: 'Volgende wedstrijd',
    });
    expect(
      within(upcomingBanner)
        .getByRole('link', { name: 'ZVC Goldgetters' })
        .getAttribute('href'),
    ).toBe('/team');
    expect(
      within(upcomingBanner)
        .getByRole('link', { name: 'FC Opkomst' })
        .getAttribute('href'),
    ).toBe('/statistieken/tegenstanders/fc-opkomst');
    expect(
      within(upcomingBanner)
        .getByRole('link', {
          name: 'Details: ZVC Goldgetters - FC Opkomst',
        })
        .getAttribute('href'),
    ).toBe('/wedstrijden/51?seizoen=2026-2027');
    expect(upcomingBanner.querySelector('a a')).toBeNull();
  });
});
