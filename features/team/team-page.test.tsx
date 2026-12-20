import { renderToString } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { TeamRosterData } from './data';
import { TeamPage } from './team-page';
import { TeamRosterContent } from './team-roster';

vi.mock('./data', () => ({
  findPublicTeamRoster: vi.fn(() => new Promise(() => {})),
}));

describe('TeamPage loading state', () => {
  it('shows a compact visible, accessible status while the roster is pending', () => {
    const markup = renderToString(<TeamPage />);

    expect(markup).toContain('role="status"');
    expect(markup).toContain('aria-label="Ploeg laden"');
    expect(markup).toContain('Ploeg laden...');
    expect(markup).not.toContain('data-slot="skeleton"');
  });

  it('renders a loaded synthetic roster after the compact loading state', () => {
    const roster: TeamRosterData = {
      corePlayers: [
        {
          id: 'synthetic-player',
          name: 'Alex Example',
          initials: 'AE',
          status: 'active',
          shirtNumber: 7,
          teamName: 'Synthetic team',
          photo: {
            src: 'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" width="64" height="80"%3E%3Crect width="64" height="80" fill="%23d4d4d8"/%3E%3C/svg%3E',
            alt: 'Synthetic portrait for Alex Example',
          },
          position: 'outfield',
          clubRole: 'player',
          licenseStatus: 'player',
          joinedYear: 2020,
        },
      ],
      reservePlayers: [],
    };
    const markup = renderToString(<TeamRosterContent roster={roster} />);

    expect(markup).toContain('Spelerskern');
    expect(markup).toContain('Alex Example');
    expect(markup).toContain('Synthetic portrait for Alex Example');
    expect(markup).not.toContain('Ploeg laden...');
  });
});
