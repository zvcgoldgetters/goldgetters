import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { RetryInvitations } from './RetryInvitations';

vi.mock('@payloadcms/ui', () => ({ useDocumentInfo: () => ({ id: 42 }) }));
afterEach(() => vi.unstubAllGlobals());
it('shows incomplete setup and lets a manager retry it', async () => {
  vi.stubGlobal(
    'fetch',
    vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({ rsvpSetupPending: true }),
      })
      .mockResolvedValueOnce({ ok: true }),
  );
  render(<RetryInvitations />);
  expect(await screen.findByText('Invitation setup incomplete.')).toBeTruthy();
  fireEvent.click(
    screen.getByRole('button', { name: 'Start or retry invitation setup' }),
  );
  expect(await screen.findByText('Invitations ready.')).toBeTruthy();
  expect(fetch).toHaveBeenLastCalledWith('/api/matches/42/retry-invitations', {
    method: 'POST',
    credentials: 'same-origin',
  });
});
