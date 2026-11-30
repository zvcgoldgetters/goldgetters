import { render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Attendees } from './Attendees';

afterEach(() => vi.unstubAllGlobals());
describe('attendee list', () => {
  it('shows the names returned by the private attendee endpoint', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({ names: ['Ada', 'Bea'] }),
      }),
    );
    render(<Attendees id="42" />);
    expect(await screen.findByText('Ada')).toBeTruthy();
    expect(screen.getByText('Bea')).toBeTruthy();
    expect(fetch).toHaveBeenCalledWith(
      '/api/rsvp-events/42/attendees',
      expect.objectContaining({
        credentials: 'same-origin',
        cache: 'no-store',
      }),
    );
  });
  it('does not display names if access fails', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false }));
    render(<Attendees id="42" />);
    await waitFor(() =>
      expect(screen.getByText(/niet beschikbaar/)).toBeTruthy(),
    );
  });
});
