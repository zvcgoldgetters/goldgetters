import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { TeamRoster } from './team-roster';

vi.mock('next/image', () => ({
  default: (props: {
    alt?: string;
    src?: string;
    className?: string;
    style?: Record<string, string>;
  }) => (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      alt={props.alt ?? ''}
      className={props.className}
      src={props.src ?? ''}
      style={props.style}
    />
  ),
}));

const makePlayer = (
  overrides: Partial<{
    id: number;
    name: string;
    initials: string;
    status: 'active' | 'reserve';
    shirtNumber: number | null;
    position: 'goalkeeper' | 'outfield' | null;
    clubRole:
      'captain' | 'chairman' | 'secretary' | 'webmaster' | 'player' | null;
    licenseStatus: 'player' | 'none' | null;
    joinedAt: string | null;
    joinedYear: number | null;
    age: number | null;
    photo: {
      src: string;
      alt: string;
      focalX?: number | null;
      focalY?: number | null;
    } | null;
  }>,
) => ({
  id: 1,
  name: 'Jan Janssens',
  initials: 'JJ',
  status: 'active' as const,
  shirtNumber: 1,
  teamName: 'ZVC Goldgetters',
  photo: null,
  position: 'outfield' as const,
  clubRole: 'player' as const,
  licenseStatus: 'player' as const,
  joinedAt: null,
  joinedYear: 2020,

  ...overrides,
});

describe('TeamRoster', () => {
  it('renders the hero, compact core cards with comparable tenure, and filterable reserves', () => {
    const currentYear = new Date().getUTCFullYear();
    const corePlayers = Array.from({ length: 7 }, (_, index) =>
      makePlayer({
        id: index + 1,
        name: `Kern Speler ${index + 1}`,
        initials: `K${index + 1}`,
        shirtNumber: index + 1,
        position: index === 0 ? 'goalkeeper' : 'outfield',
        clubRole: index === 1 ? 'captain' : 'player',
        joinedYear: index === 0 ? 2011 : 2020,
        ...(index === 0
          ? {
              photo: {
                src: '/api/media/file/player.jpg',
                alt: 'Kern Speler 1',
                focalX: 48,
                focalY: 72,
              },
            }
          : {}),
      }),
    );
    const reservePlayers = [
      makePlayer({
        id: 20,
        name: 'Reserve Keeper',
        initials: 'RK',
        status: 'reserve',
        shirtNumber: null,
        position: 'goalkeeper',
        licenseStatus: 'player',
      }),
      makePlayer({
        id: 21,
        name: 'Reserve Veld',
        initials: 'RV',
        status: 'reserve',
        shirtNumber: null,
        position: 'outfield',
        licenseStatus: 'none',
      }),
    ];

    render(
      <TeamRoster
        roster={{
          hero: {
            teamName: 'ZVC Goldgetters',
            leagueName: 'JM Silver Liga',
            image: null,
            logo: null,
            kitImage: null,
            coreCount: 7,
            reserveCount: 2,
          },
          corePlayers,
          reservePlayers,
        }}
      />,
    );

    const playerImage = screen.getByAltText('Kern Speler 1');
    expect(playerImage.className).toContain(
      'object-[position:var(--media-focal)]',
    );
    expect(
      (playerImage as HTMLImageElement).style.getPropertyValue('--media-focal'),
    ).toBe('48% 72%');

    expect(
      screen.getByRole('heading', { name: 'Team', level: 1 }),
    ).toBeTruthy();
    expect(screen.queryByText('Uitrusting & Logo')).toBeNull();
    expect(screen.queryByText('Uitrusting')).toBeNull();
    expect(screen.queryByText('Logo')).toBeNull();
    expect(screen.queryByText('ZVC')).toBeNull();
    expect(screen.queryByText('KIT')).toBeNull();
    expect(screen.queryByText('Kernoverzicht')).toBeNull();
    expect(
      screen.getByText('7 kernspelers · 2 aansluitende kern'),
    ).toBeTruthy();
    const longTenureJoinedYear = corePlayers[0]?.joinedYear ?? currentYear;
    const recentTenureJoinedYear = corePlayers[1]?.joinedYear ?? currentYear;
    const reserveTenureJoinedYear =
      reservePlayers[0]?.joinedYear ?? currentYear;
    const longTenureYears = currentYear - longTenureJoinedYear;
    const recentTenureYears = currentYear - recentTenureJoinedYear;
    const longTenure = screen.getByRole('progressbar', {
      name: `Kern Speler 1: ${longTenureYears} jaar lid sinds ${longTenureJoinedYear}`,
    });
    const recentTenure = screen.getByRole('progressbar', {
      name: `Kern Speler 2: ${recentTenureYears} jaar lid sinds ${recentTenureJoinedYear}`,
    });
    expect(Number(longTenure.getAttribute('value'))).toBeGreaterThan(
      Number(recentTenure.getAttribute('value')),
    );
    expect(longTenure.getAttribute('max')).toBe(String(longTenureYears));
    expect(recentTenure.getAttribute('max')).toBe(String(longTenureYears));
    expect(screen.getByLabelText('Rugnummer 1')).toBeTruthy();
    expect(screen.getByText('Kapitein')).toBeTruthy();
    expect(screen.queryByText('Verjaardagskalender')).toBeNull();
    expect(screen.queryByText('Leeftijd')).toBeNull();
    expect(screen.queryByText('14/05')).toBeNull();
    expect(screen.queryByText('29 j')).toBeNull();

    const reserveRegion = screen.getByRole('region', {
      name: 'Aanvullende selectie',
    });
    expect(within(reserveRegion).queryByText('Licentie')).toBeNull();
    expect(within(reserveRegion).getByText('Reserve Keeper')).toBeTruthy();
    expect(within(reserveRegion).getByText('Reserve Veld')).toBeTruthy();
    const reservePlayerLink = within(reserveRegion).getByRole('link', {
      name: 'Reserve Keeper',
    });
    expect(reservePlayerLink.getAttribute('href')).toBe('/team/20');
    expect(reservePlayerLink.className).toContain('after:inset-0');
    expect(reservePlayerLink.closest('tr')?.className).toContain('relative');
    expect(
      within(reserveRegion).getByRole('progressbar', {
        name: `Reserve Keeper: ${currentYear - reserveTenureJoinedYear} jaar lid sinds ${reserveTenureJoinedYear}`,
      }),
    ).toBeTruthy();

    const reserveTabs = within(reserveRegion).getAllByRole('tab');
    const reservePanel = within(reserveRegion).getByRole('tabpanel');
    expect(reservePanel.getAttribute('tabindex')).toBe('0');
    const allTab = within(reserveRegion).getByRole('tab', { name: 'Alle' });
    expect(reservePanel.getAttribute('aria-labelledby')).toBe(allTab.id);
    reserveTabs.forEach((tab) => {
      expect(tab.getAttribute('aria-controls')).toBe(reservePanel.id);
    });

    const goalkeeperTab = within(reserveRegion).getByRole('tab', {
      name: 'Doelman',
    });
    fireEvent.mouseDown(goalkeeperTab);
    fireEvent.click(goalkeeperTab);
    expect(reservePanel.getAttribute('aria-labelledby')).toBe(goalkeeperTab.id);
    expect(within(reserveRegion).getByText('Reserve Keeper')).toBeTruthy();
    expect(within(reserveRegion).queryByText('Reserve Veld')).toBeNull();
  });

  it('covers optional roles, missing metadata, outfield/all reserve filters, and hero media', () => {
    const corePlayers = [
      makePlayer({
        id: 10,
        name: 'Voorzitter Speler',
        initials: 'VS',
        shirtNumber: null,
        position: null,
        clubRole: 'chairman',
        joinedYear: null,
      }),
      makePlayer({
        id: 11,
        name: 'Secretaris Speler',
        initials: 'SS',
        shirtNumber: 11,
        position: 'outfield',
        clubRole: 'secretary',
        joinedYear: 2024,
      }),
      makePlayer({
        id: 12,
        name: 'Webmaster Speler',
        initials: 'WS',
        shirtNumber: 12,
        position: 'outfield',
        clubRole: 'webmaster',
        joinedYear: 2025,
      }),
      makePlayer({
        id: 13,
        name: 'Zonder Rol',
        initials: 'ZR',
        shirtNumber: null,
        position: 'goalkeeper',
        clubRole: null,
        joinedYear: null,
      }),
    ];
    const reservePlayers = [
      makePlayer({
        id: 30,
        name: 'Reserve Onbekend',
        initials: 'RO',
        status: 'reserve',
        shirtNumber: 30,
        position: null,
        clubRole: 'captain',
        joinedYear: null,
      }),
      makePlayer({
        id: 31,
        name: 'Reserve Doelman',
        initials: 'RD',
        status: 'reserve',
        shirtNumber: 31,
        position: 'goalkeeper',
        clubRole: null,
        joinedYear: 2022,
      }),
      makePlayer({
        id: 32,
        name: 'Reserve Veldspeler',
        initials: 'RV',
        status: 'reserve',
        shirtNumber: 32,
        position: 'outfield',
        clubRole: 'player',
        joinedYear: 2023,
      }),
    ];

    render(
      <TeamRoster
        roster={{
          hero: {
            teamName: 'ZVC Goldgetters',
            leagueName: null,
            image: { src: '/api/media/file/team.jpg', alt: 'Ploegfoto' },
            logo: { src: '/api/media/file/logo.png', alt: 'Clublogo' },
            kitImage: { src: '/api/media/file/kit.jpg', alt: 'Uitrusting' },
            coreCount: 4,
            reserveCount: 3,
          },
          corePlayers,
          reservePlayers,
        }}
      />,
    );

    expect(screen.getByText('Voorzitter')).toBeTruthy();
    expect(screen.getByText('Secretaris')).toBeTruthy();
    expect(screen.getByText('Webmaster')).toBeTruthy();
    expect(screen.getByText('Uitrusting & Logo')).toBeTruthy();
    expect(screen.getByAltText('Ploegfoto')).toBeTruthy();
    expect(screen.getByAltText('Clublogo')).toBeTruthy();
    expect(screen.getByAltText('Uitrusting')).toBeTruthy();
    expect(screen.getByText('Logo')).toBeTruthy();
    expect(screen.getByText('Uitrusting')).toBeTruthy();
    const logoImage = screen.getByAltText('Clublogo');
    const asideCard = logoImage.closest('[data-slot="card"]');
    expect(asideCard?.className).toContain('bg-card');
    expect(asideCard?.className).toContain('py-0');
    expect(asideCard?.className).toContain('gap-0');
    const teamPhotoCard = screen
      .getByAltText('Ploegfoto')
      .closest('[data-slot="card"]');
    expect(teamPhotoCard?.className).toContain('bg-card');
    expect(logoImage.parentElement?.className).not.toContain('border');
    expect(logoImage.parentElement?.className).not.toContain('rounded-xl');
    expect(logoImage.closest('.grid')?.classList.contains('grid-cols-2')).toBe(
      true,
    );

    const reserveRegion = screen.getByRole('region', {
      name: 'Aanvullende selectie',
    });
    const outfieldTab = within(reserveRegion).getByRole('tab', {
      name: 'Veldspeler',
    });
    fireEvent.mouseDown(outfieldTab);
    fireEvent.click(outfieldTab);
    expect(within(reserveRegion).getByText('Reserve Veldspeler')).toBeTruthy();
    expect(within(reserveRegion).queryByText('Reserve Doelman')).toBeNull();

    const allTab = within(reserveRegion).getByRole('tab', { name: 'Alle' });
    fireEvent.mouseDown(allTab);
    fireEvent.click(allTab);
    expect(within(reserveRegion).getByText('Reserve Onbekend')).toBeTruthy();
    expect(within(reserveRegion).getByText('Reserve Doelman')).toBeTruthy();

    const unknownRow = within(reserveRegion)
      .getByText('Reserve Onbekend')
      .closest('tr');
    expect(unknownRow).toBeTruthy();
    expect(unknownRow?.querySelector('span.sm\\:hidden')).toBeNull();
    expect(unknownRow?.querySelectorAll('td')[1]?.textContent).toBe('—');
  });

  it('renders only present hero media slots without placeholder boxes', () => {
    const corePlayers = [makePlayer({ id: 1, name: 'Kern Speler 1' })];
    const baseHero = {
      teamName: 'ZVC Goldgetters',
      leagueName: 'JM Silver Liga',
      image: null,
      logo: null,
      kitImage: null,
      coreCount: 1,
      reserveCount: 0,
    };

    const { rerender } = render(
      <TeamRoster
        roster={{
          hero: {
            ...baseHero,
            image: { src: '/api/media/file/team.jpg', alt: 'Ploegfoto' },
            logo: { src: '/api/media/file/logo.png', alt: 'Clublogo' },
          },
          corePlayers,
          reservePlayers: [],
        }}
      />,
    );

    expect(screen.getByAltText('Ploegfoto')).toBeTruthy();
    expect(screen.getByAltText('Clublogo')).toBeTruthy();
    expect(
      screen.getByRole('heading', { name: 'Logo', level: 2 }),
    ).toBeTruthy();
    expect(screen.getAllByText('Logo')).toHaveLength(1);
    expect(
      screen
        .getByAltText('Clublogo')
        .closest('.grid')
        ?.classList.contains('grid-cols-2'),
    ).toBe(false);
    expect(
      screen
        .getByAltText('Clublogo')
        .closest('.grid')
        ?.classList.contains('grid-cols-1'),
    ).toBe(true);
    expect(screen.queryByText('Uitrusting')).toBeNull();
    expect(screen.queryByText('KIT')).toBeNull();

    rerender(
      <TeamRoster
        roster={{
          hero: {
            ...baseHero,
            image: { src: '/api/media/file/team.jpg', alt: 'Ploegfoto' },
          },
          corePlayers,
          reservePlayers: [],
        }}
      />,
    );

    expect(screen.getByAltText('Ploegfoto')).toBeTruthy();
    expect(screen.queryByText('Uitrusting & Logo')).toBeNull();
    expect(screen.queryByText('Logo')).toBeNull();
    expect(screen.queryByText('Uitrusting')).toBeNull();
    expect(screen.queryByText('ZVC')).toBeNull();
    expect(screen.queryByText('KIT')).toBeNull();

    rerender(
      <TeamRoster
        roster={{
          hero: {
            ...baseHero,
            kitImage: {
              src: '/api/media/file/kit.jpg',
              alt: 'Uitrusting foto',
            },
          },
          corePlayers,
          reservePlayers: [],
        }}
      />,
    );

    expect(
      screen.getByText('1 kernspelers · 0 aansluitende kern'),
    ).toBeTruthy();
    expect(screen.getByAltText('Uitrusting foto')).toBeTruthy();
    expect(
      screen.getByRole('heading', { name: 'Uitrusting', level: 2 }),
    ).toBeTruthy();
    expect(screen.getAllByText('Uitrusting')).toHaveLength(1);
    expect(
      screen
        .getByAltText('Uitrusting foto')
        .closest('.grid')
        ?.classList.contains('grid-cols-2'),
    ).toBe(false);
    expect(
      screen
        .getByAltText('Uitrusting foto')
        .closest('[data-slot="card"]')
        ?.parentElement?.classList.contains('max-w-sm'),
    ).toBe(true);
    expect(screen.queryByText('Logo')).toBeNull();
    expect(screen.queryByText('ZVC')).toBeNull();

    rerender(
      <TeamRoster
        roster={{
          hero: {
            ...baseHero,
            logo: { src: '/api/media/file/logo.png', alt: 'Clublogo' },
          },
          corePlayers,
          reservePlayers: [],
        }}
      />,
    );

    expect(
      screen.getByText('1 kernspelers · 0 aansluitende kern'),
    ).toBeTruthy();
    expect(screen.getByAltText('Clublogo')).toBeTruthy();
    expect(
      screen.getByRole('heading', { name: 'Logo', level: 2 }),
    ).toBeTruthy();
    expect(screen.queryByText('Uitrusting')).toBeNull();
    expect(screen.queryByText('ZVC')).toBeNull();
    expect(screen.queryByText('KIT')).toBeNull();
  });

  it('allows long core player names and metadata to wrap inside narrower editorial cards', () => {
    const monthsAgo = 11;
    const now = new Date();
    const elevenMonthsAgo = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - monthsAgo, 1),
    ).toISOString();
    const corePlayers = [
      makePlayer({
        id: 101,
        name: 'Pieter-Jan De Smet',
        initials: 'PS',
        shirtNumber: 7,
        position: 'outfield',
        joinedAt: elevenMonthsAgo,
        joinedYear: new Date(elevenMonthsAgo).getUTCFullYear(),
      }),
      makePlayer({
        id: 102,
        name: 'Maximiliaan Van der Velde',
        initials: 'MV',
        shirtNumber: 10,
        position: 'outfield',
        clubRole: 'captain',
        joinedAt: elevenMonthsAgo,
        joinedYear: new Date(elevenMonthsAgo).getUTCFullYear(),
      }),
    ];

    render(
      <TeamRoster
        roster={{
          hero: null,
          corePlayers,
          reservePlayers: [],
        }}
      />,
    );

    ['Pieter-Jan De Smet', 'Maximiliaan Van der Velde'].forEach((name) => {
      const heading = screen.getByRole('heading', { level: 3, name });
      expect(heading.className).not.toContain('truncate');
      expect(heading.className).toContain('break-words');
      expect(heading.className).toContain('min-w-0');
      expect(heading.className).toContain('max-w-full');

      const card = heading.closest('[data-slot="card"]');
      expect(card).toBeTruthy();
      const position = within(card as HTMLElement).getByText('Veldspeler');
      const tenure = within(card as HTMLElement).getByText(/11 maanden lid/);
      const metaRow = position.parentElement;
      expect(metaRow).toBe(tenure.parentElement?.parentElement);
      expect(metaRow?.className).toContain('flex-wrap');
      expect(metaRow?.className).toContain('justify-between');
    });
  });

  it('renders an empty state when no core or reserve players exist', () => {
    render(
      <TeamRoster
        roster={{
          hero: null,
          corePlayers: [],
          reservePlayers: [],
        }}
      />,
    );

    expect(
      screen.getByRole('heading', { name: 'Team', level: 1 }),
    ).toBeTruthy();
    expect(
      screen.getByText('Er zijn momenteel geen spelers beschikbaar.'),
    ).toBeTruthy();
  });
});
