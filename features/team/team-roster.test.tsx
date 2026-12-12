import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { TeamRoster } from './team-roster';

describe('TeamRoster', () => {
  it('renders core and reserve player lists with shirt numbers and team names', () => {
    render(
      <TeamRoster
        roster={{
          corePlayers: [
            {
              id: 1,
              name: 'Jan Janssens',
              status: 'active',
              shirtNumber: 10,
              teamName: 'ZVC Goldgetters',
            },
          ],
          reservePlayers: [
            {
              id: 2,
              name: 'Piet Peeters',
              status: 'reserve',
              shirtNumber: null,
              teamName: null,
            },
          ],
        }}
      />,
    );

    expect(
      screen.getByRole('heading', { name: 'Ploeg', level: 1 }),
    ).toBeTruthy();

    const coreRegion = screen.getByRole('region', { name: 'Kern' });
    expect(within(coreRegion).getByText('Jan Janssens')).toBeTruthy();
    expect(within(coreRegion).getByText('#10')).toBeTruthy();
    expect(within(coreRegion).getByText('ZVC Goldgetters')).toBeTruthy();

    const reserveRegion = screen.getByRole('region', { name: 'Reserves' });
    expect(within(reserveRegion).getByText('Piet Peeters')).toBeTruthy();
    expect(within(reserveRegion).queryByText(/^#/)).toBeNull();
  });

  it('renders an empty state when no core or reserve players exist', () => {
    render(
      <TeamRoster
        roster={{
          corePlayers: [],
          reservePlayers: [],
        }}
      />,
    );

    expect(
      screen.getByRole('heading', { name: 'Ploeg', level: 1 }),
    ).toBeTruthy();
    expect(
      screen.getByText(
        'Er zijn momenteel geen kern- of reservespelers beschikbaar.',
      ),
    ).toBeTruthy();
  });
});
