import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { HomePageSections } from './home-page';
import type { HomePageData } from './home-selectors';

const SAMPLE_DATA: HomePageData = {
  matchState: {
    featuredMatch: {
      id: 42,
      title: 'ZVC Goldgetters - FC Example',
      date: '2027-01-15T19:30:00.000Z',
      status: 'scheduled',
      homeTeamName: 'ZVC Goldgetters',
      awayTeamName: 'FC Example',
      homeTeamImage: null,
      awayTeamImage: null,
      homeScore: null,
      awayScore: null,
      seasonName: '2026-2027',
      leagueName: 'JM Silver Liga',
      venueName: 'Sporthal Voorbeeld',
    },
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

  it('renders sections 2-6 with real data, links, and no excluded Stitch placeholders', () => {
    const { container } = render(<HomePageSections data={SAMPLE_DATA} />);

    expect(
      screen.getByRole('heading', { name: 'Volgende wedstrijd', level: 2 }),
    ).toBeTruthy();
    expect(
      screen.getByRole('heading', {
        name: 'Zwart en goud op elk terrein.',
        level: 2,
      }),
    ).toBeTruthy();
    expect(
      screen.getByRole('heading', {
        name: 'De kern van dit seizoen',
        level: 2,
      }),
    ).toBeTruthy();
    expect(
      screen.getByRole('heading', { name: "Recente foto's", level: 2 }),
    ).toBeTruthy();
    expect(
      screen.getByRole('heading', {
        name: 'Supporter of een vraag?',
        level: 2,
      }),
    ).toBeTruthy();

    expect(screen.getByText('2011')).toBeTruthy();
    expect(screen.getByText('12')).toBeTruthy();
    expect(screen.getAllByText('JM Silver Liga').length).toBeGreaterThan(0);
    const scorerName = screen.getByText('Dries Peeters');
    expect(scorerName.closest('ol')?.getAttribute('role')).toBe('list');
    expect(screen.getAllByRole('listitem')).toContain(scorerName.closest('li'));
    expect(screen.getByText('7 doelp. · 2 assists')).toBeTruthy();
    const playerNameHeading = screen.getByRole('heading', {
      name: 'Jan Janssens',
      level: 3,
    });
    expect(playerNameHeading.className).toContain('font-display');
    expect(playerNameHeading.className).toContain('font-semibold');
    expect(playerNameHeading.className).toContain('break-words');
    expect(screen.getByText('Kapitein')).toBeTruthy();
    expect(screen.getByText('Wintertoernooi')).toBeTruthy();
    expect(screen.getByText("14 foto's")).toBeTruthy();

    // Verify excluded content never appears on /
    const text = container.textContent;
    expect(text).not.toContain('Klassement');
    expect(text).not.toContain('Sponsor worden');
    expect(text).not.toContain('Sporthal Zemst');
    expect(text).not.toContain('licenseStatus');
    expect(screen.queryByRole('heading', { name: 'Nieuws' })).toBeNull();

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
        isOffseason: false,
        recentForm: [],
      },
      topScorers: [],
      hero: null,
      corePlayers: [],
      albums: [],
    };

    render(<HomePageSections data={emptyData} />);

    expect(screen.getByText('Geen wedstrijden beschikbaar')).toBeTruthy();
    expect(screen.getByText('Nog geen doelpunten geregistreerd.')).toBeTruthy();
    expect(
      screen.getByText('De kernspelers zijn momenteel niet beschikbaar.'),
    ).toBeTruthy();
    expect(
      screen.getByText('Er zijn nog geen gepubliceerde fotoalbums.'),
    ).toBeTruthy();
    expect(screen.queryByText('Kernspelers')).toBeNull();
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
