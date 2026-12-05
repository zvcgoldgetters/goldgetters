import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { OpenRsvps } from './OpenRsvps';

vi.mock('@payloadcms/ui', () => ({ useDocumentInfo: () => ({ id: 42 }) }));
afterEach(() => vi.unstubAllGlobals());
it('opens RSVPs without claiming an email was sent', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true }));
  render(<OpenRsvps />);
  fireEvent.click(screen.getByRole('button', { name: 'Open RSVPs' }));
  expect(
    await screen.findByText('RSVPs are open. No email was sent.'),
  ).toBeTruthy();
  expect(fetch).toHaveBeenCalledWith('/api/rsvp-events/42/open', {
    method: 'POST',
    credentials: 'same-origin',
  });
});
