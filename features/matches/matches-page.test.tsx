import { renderToString } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { MatchesPage } from './matches-page';

vi.mock('./data', () => ({
  findPublicMatches: vi.fn(() => new Promise(() => {})),
}));

describe('MatchesPage loading state', () => {
  it('shows the calendar heading and loading status while matches are pending', () => {
    const markup = renderToString(<MatchesPage />);

    expect(markup).toContain('Wedstrijden &amp; Kalender.');
    expect(markup).toContain('role="status"');
    expect(markup).toContain('aria-label="Wedstrijden laden"');
  });
});
