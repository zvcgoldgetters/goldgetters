'use client';

import { useDocumentInfo } from '@payloadcms/ui';
import { useState } from 'react';

export function OpenRsvps() {
  const { id } = useDocumentInfo();
  const [message, setMessage] = useState('');
  const [pending, setPending] = useState(false);
  if (!id) {
    return null;
  }
  return (
    <div>
      <button
        type="button"
        disabled={pending}
        onClick={() => {
          void (async () => {
            setPending(true);
            try {
              const response = await fetch(
                `/api/rsvp-events/${encodeURIComponent(String(id))}/open`,
                { method: 'POST', credentials: 'same-origin' },
              );
              setMessage(
                response.ok
                  ? 'RSVPs are open. No email was sent.'
                  : 'Could not open RSVPs.',
              );
            } catch {
              setMessage('Could not open RSVPs.');
            } finally {
              setPending(false);
            }
          })();
        }}
      >
        Open RSVPs
      </button>
      <span role="status">{message}</span>
    </div>
  );
}
