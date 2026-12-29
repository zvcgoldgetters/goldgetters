import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { HomePageSections } from './home-page';
import type { HomePageData } from './home-selectors';

const SAMPLE_PLAYED_MATCH = {
  id: 41,
  title: 'ZVC De Oprukkers - ZVC Goldgetters',
  date: '2026-12-20T20:00:00.000Z',
  status: 'played' as const,
  homeTeamName: 'ZVC De Oprukkers',
  awayTeamName: 'ZVC Goldgetters',
  homeTeamImage: null,
  awayTeamImage: null,
  homeScore: 11,
  awayScore: 8,
  seasonName: '2026-2027',
  leagueName: 'JM Silver Liga',
  venueName: 'SEH Binder Puurs',
};

const SAMPLE_UPCOMING_MATCH = {
  id: 42,
  title: 'ZVC Goldgetters - FC Example',
  date: '2027-01-15T19:30:00.000Z',
  status: 'scheduled' as const,
  homeTeamName: 'ZVC Goldgetters',
  awayTeamName: 'FC Example',
  homeTeamImage: null,
  awayTeamImage: null,
  homeScore: null,
  awayScore: null,
  seasonName: '2026-2027',
  leagueName: 'JM Silver Liga',
  venueName: 'Sporthal Voorbeeld',
};

const SAMPLE_DATA: HomePageData = {
  matchState: {
    featuredMatch: SAMPLE_PLAYED_MATCH,
    latestResult: SAMPLE_PLAYED_MATCH,
    upcomingMatches: [SAMPLE_UPCOMING_MATCH],
    isOffseason: false,
    recentForm: [
      { id: 1, outcome: 'W' },
      { id: 2, outcome: 'G' },
      { id: 3, outcome: 'V' },
    ],
  },
  topScorers: [
    {
      playerId: 10,
      playerName: 'Dries Peeters',
      shirtNumber: 10,
      appearances: 5,
      goals: 7,
      assists: 2,
      yellowCards: 0,
      redCards: 0,
      ownGoals: 0,
    },
  ],
  clubTotals: {
    matchCount: 578,
    totalGoalsFor: 2145,
  },
  hero: {
    teamName: 'ZVC Goldgetters',
    leagueName: 'JM Silver Liga',
    image: null,
    logo: null,
    kitImage: null,
    coreCount: 12,
    reserveCount: 4,
  },
  corePlayers: [
    {
      id: 1,
      name: 'Jan Janssens',
      initials: 'JJ',
      status: 'active',
      shirtNumber: 7,
      teamName: 'ZVC Goldgetters',
      photo: null,
      position: 'outfield',
      clubRole: 'captain',
      joinedYear: 2018,
    },
  ],
  news: [
    {
      id: '1',
      title: 'Start van het nieuwe zaalseizoen',
      slug: 'start-nieuwe-zaalseizoen',
      publishedAt: '2026-12-18T10:00:00.000Z',
      excerpt: 'Een korte vooruitblik op de eerste speeldag.',
      readingTimeMinutes: 2,
      image: null,
    },
  ],
  albums: [
    {
      id: 9,
      slug: 'wintertoernooi-9',
      title: 'Wintertoernooi',
      eventDate: '2026-12-10T12:00:00.000Z',
      seasonLabel: '2026-2027',
      photoCount: 14,
      coverImage: null,
    },
  ],
};

describe('HomePageSections', () => {
  it('renders the whole core roster in its existing order', () => {
    const corePlayers = Array.from({ length: 7 }, (_, index) => ({
      ...SAMPLE_DATA.corePlayers[0],
      id: index + 1,
      name: `Speler ${index + 1}`,
    }));
    render(<HomePageSections data={{ ...SAMPLE_DATA, corePlayers }} />);

    const roster = screen.getByRole('list', {
      name: 'De kern van dit seizoen',
    });
    expect(
      within(roster)
        .getAllByRole('heading', { level: 3 })
        .map((heading) => heading.textContent),
    ).toEqual(corePlayers.map((player) => player.name));
  });

  it('renders redesigned Match Center, 4 verified club stats, news, albums, and contact CTA without excluded content', () => {
    const { container } = render(<HomePageSections data={SAMPLE_DATA} />);

    expect(
      screen.getByRole('heading', { name: 'Wedstrijdcentrum', level: 2 }),
    ).toBeTruthy();
    expect(screen.queryByText('Afgesloten seizoen')).toBeNull();
    expect(screen.getByText('Laatste uitslag')).toBeTruthy();
    expect(screen.getByText('11')).toBeTruthy();
    expect(screen.getByText('8')).toBeTruthy();
    expect(
      screen
        .getByRole('link', { name: 'Wedstrijdverslag' })
        .getAttribute('href'),
    ).toBe('/wedstrijden/41');
    expect(
      screen
        .getByText('ZVC Goldgetters – FC Example')
        .closest('a')
        ?.getAttribute('href'),
    ).toBe('/wedstrijden/42');
    expect(screen.getByText('Thuis')).toBeTruthy();

    expect(
      screen.getByRole('heading', {
        name: 'Zwart en goud op elk terrein.',
        level: 2,
      }),
    ).toBeTruthy();
    expect(screen.getByText('2011')).toBeTruthy();
    expect(screen.getByText('12')).toBeTruthy();
    expect(screen.getByText('578')).toBeTruthy();
    expect(screen.getByText('2145')).toBeTruthy();
    expect(
      screen.getByText(
        'Aantal wedstrijden en doelpunten zijn totalen over alle geregistreerde seizoenen.',
      ),
    ).toBeTruthy();

    const scorerName = screen.getByText('Dries Peeters');
    expect(scorerName.closest('ol')?.getAttribute('role')).toBe('list');
    expect(screen.getAllByRole('listitem')).toContain(scorerName.closest('li'));
    expect(screen.getByText('7 doelp. · 2 assists')).toBeTruthy();

    expect(
      screen.getByRole('heading', {
        name: 'De kern van dit seizoen',
        level: 2,
      }),
    ).toBeTruthy();
    expect(screen.getByText('Kapitein')).toBeTruthy();

    expect(
      screen.getByRole('heading', { name: 'Laatste nieuws', level: 2 }),
    ).toBeTruthy();
    expect(
      screen.getByRole('heading', {
        name: 'Start van het nieuwe zaalseizoen',
        level: 3,
      }),
    ).toBeTruthy();
    expect(
      screen
        .getByText('Start van het nieuwe zaalseizoen')
        .closest('a')
        ?.getAttribute('href'),
    ).toBe('/nieuws/start-nieuwe-zaalseizoen');
    expect(
      screen.getByRole('link', { name: 'Alle nieuws' }).getAttribute('href'),
    ).toBe('/nieuws');

    expect(
      screen.getByRole('heading', { name: "Recente foto's", level: 2 }),
    ).toBeTruthy();
    expect(screen.getByText('Wintertoernooi')).toBeTruthy();
    expect(screen.getByText("14 foto's")).toBeTruthy();

    expect(
      screen.getByRole('heading', {
        name: 'Supporter of een vraag?',
        level: 2,
      }),
    ).toBeTruthy();

    // Verify excluded content never appears on /
    const text = container.textContent;
    expect(text).not.toContain('Klassement');
    expect(text).not.toContain('Sponsor worden');
    expect(text).not.toContain('Sporthal Zemst');
    expect(text).not.toContain('licenseStatus');

    // No player detail links (#287 is M8)
    const links = screen.getAllByRole('link');
    links.forEach((link) => {
      expect(link.getAttribute('href')).not.toMatch(/\/team\/|\/spelers\//);
    });
  });

  it('renders graceful empty states when optional data is missing', () => {
    const emptyData: HomePageData = {
      matchState: {
        featuredMatch: null,
        latestResult: null,
        upcomingMatches: [],
        isOffseason: false,
        recentForm: [],
      },
      topScorers: [],
      clubTotals: null,
      hero: null,
      corePlayers: [],
      news: [],
      albums: [],
    };

    render(<HomePageSections data={emptyData} />);

    expect(screen.getByText('Geen wedstrijden beschikbaar')).toBeTruthy();
    expect(screen.getByText('Geen komende wedstrijden gepland.')).toBeTruthy();
    expect(
      screen.getByText('Nog geen doelpunten geregistreerd dit seizoen.'),
    ).toBeTruthy();
    expect(
      screen.getByText('De kernspelers zijn momenteel niet beschikbaar.'),
    ).toBeTruthy();
    expect(
      screen.getByText('Er zijn nog geen gepubliceerde nieuwsberichten.'),
    ).toBeTruthy();
    expect(
      screen.getByText('Er zijn nog geen gepubliceerde fotoalbums.'),
    ).toBeTruthy();
    expect(screen.queryByText('Kernspelers')).toBeNull();
    expect(screen.queryByText('Gespeelde wedstrijden')).toBeNull();
    expect(screen.queryByText('Doelpunten')).toBeNull();
  });

  it('uses singular assist wording when a top scorer has exactly 1 assist', () => {
    render(
      <HomePageSections
        data={{
          ...SAMPLE_DATA,
          topScorers: [
            {
              ...SAMPLE_DATA.topScorers[0],
              assists: 1,
            },
          ],
        }}
      />,
    );

    expect(screen.getByText('7 doelp. · 1 assist')).toBeTruthy();
  });
});
