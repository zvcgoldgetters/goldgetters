import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { TeamRoster } from './team-roster';

vi.mock('next/image', () => ({
  default: (props: { alt?: string; src?: string }) => (
    // eslint-disable-next-line @next/next/no-img-element
    <img alt={props.alt ?? ''} src={props.src ?? ''} />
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
    joinedYear: number | null;
    age: number | null;
    photo: { src: string; alt: string } | null;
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
  joinedYear: 2020,
  age: 29,
  birthdayDayMonth: '14/05',
  birthdaySortKey: 514,
  ...overrides,
});

describe('TeamRoster', () => {
  it('renders the editorial description for a shared player photo', () => {
    render(
      <TeamRoster
        roster={{
          hero: null,
          corePlayers: [
            makePlayer({
              photo: { src: '/shared.jpg', alt: 'Club editorial portrait' },
            }),
          ],
          reservePlayers: [],
          birthdays: [],
        }}
      />,
    );
    expect(screen.getByAltText('Club editorial portrait')).toBeTruthy();
  });
  it('renders the hero, 4-col core squad with balancing summary card, filterable reserves table, and birthday calendar', () => {
    const corePlayers = Array.from({ length: 7 }, (_, index) =>
      makePlayer({
        id: index + 1,
        name: `Kern Speler ${index + 1}`,
        initials: `K${index + 1}`,
        shirtNumber: index + 1,
        position: index === 0 ? 'goalkeeper' : 'outfield',
        clubRole: index === 1 ? 'captain' : 'player',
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
          birthdays: [
            {
              id: 1,
              name: 'Kern Speler 1',
              dayMonth: '14/05',
              age: 29,
              sortKey: 514,
            },
          ],
        }}
      />,
    );

    expect(
      screen.getByRole('heading', { name: 'Selectie & Ploeg.', level: 1 }),
    ).toBeTruthy();
    expect(screen.getByText('Uitrusting & Schild')).toBeTruthy();
    expect(screen.getByText('Kernoverzicht')).toBeTruthy();
    expect(screen.getByText('#01')).toBeTruthy();
    expect(screen.getByText('Kapitein')).toBeTruthy();
    expect(screen.getByText('Verjaardagskalender')).toBeTruthy();
    expect(screen.getByText('14/05')).toBeTruthy();
    expect(
      screen
        .getByRole('link', { name: 'Bekijk wedstrijdkalender →' })
        .getAttribute('href'),
    ).toBe('/wedstrijden');

    const reserveRegion = screen.getByRole('region', { name: 'Reserven' });
    expect(within(reserveRegion).getByText('Reserve Keeper')).toBeTruthy();
    expect(within(reserveRegion).getByText('Reserve Veld')).toBeTruthy();

    const goalkeeperTab = within(reserveRegion).getByRole('tab', {
      name: 'Doelman',
    });
    fireEvent.mouseDown(goalkeeperTab);
    fireEvent.click(goalkeeperTab);
    expect(within(reserveRegion).getByText('Reserve Keeper')).toBeTruthy();
    expect(within(reserveRegion).queryByText('Reserve Veld')).toBeNull();
  });

  it('describes core portraits and reserve avatars with the player name', () => {
    render(
      <TeamRoster
        roster={{
          hero: null,
          corePlayers: [
            makePlayer({
              id: 1,
              name: 'Kern Speler',
              photo: {
                src: '/api/media/file/kern-speler-960.jpg',
                alt: 'Kern Speler',
              },
            }),
          ],
          reservePlayers: [
            makePlayer({
              id: 2,
              name: 'Reserve Keeper',
              initials: 'RK',
              status: 'reserve',
              shirtNumber: null,
              position: 'goalkeeper',
              photo: {
                src: '/api/media/file/reserve-keeper-960.jpg',
                alt: 'Reserve Keeper',
              },
            }),
          ],
          birthdays: [],
        }}
      />,
    );

    expect(screen.getByAltText('Kern Speler')).toBeTruthy();
    expect(
      within(screen.getByRole('region', { name: 'Reserven' })).getByAltText(
        'Reserve Keeper',
      ),
    ).toBeTruthy();
  });

  it('renders an empty state when no core or reserve players exist', () => {
    render(
      <TeamRoster
        roster={{
          hero: null,
          corePlayers: [],
          reservePlayers: [],
          birthdays: [],
        }}
      />,
    );

    expect(
      screen.getByRole('heading', { name: 'Selectie & Ploeg.', level: 1 }),
    ).toBeTruthy();
    expect(
      screen.getByText(
        'Er zijn momenteel geen kern- of reservespelers beschikbaar.',
      ),
    ).toBeTruthy();
  });
});
