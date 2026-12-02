'use client';

import { useDocumentInfo } from '@payloadcms/ui';
import { useEffect, useState } from 'react';

export function RetryInvitations() {
  const { id } = useDocumentInfo();
  const [status, setStatus] = useState('Checking invitation setup...');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!id) {
      return;
    }
    const controller = new AbortController();
    fetch(`/api/matches/${encodeURIComponent(String(id))}?depth=0`, {
      signal: controller.signal,
      credentials: 'same-origin',
      cache: 'no-store',
    })
      .then(async (response) => {
        if (!response.ok) {
          throw new Error('Unavailable');
        }
        const match = (await response.json()) as { rsvpSetupPending?: boolean };
        setStatus(
          match.rsvpSetupPending === false
            ? 'Invitations ready.'
            : 'Invitation setup incomplete.',
        );
      })
      .catch((error: unknown) => {
        if (!(error instanceof DOMException && error.name === 'AbortError')) {
          setStatus('Could not check invitation setup.');
        }
      });
    return () => controller.abort();
  }, [id]);
  if (!id) {
    return null;
  }
  return (
    <div>
      <button
        type="button"
        disabled={busy}
        onClick={() => {
          void (async () => {
            setBusy(true);
            try {
              const response = await fetch(
                `/api/matches/${encodeURIComponent(String(id))}/retry-invitations`,
                { method: 'POST', credentials: 'same-origin' },
              );
              setStatus(
                response.ok
                  ? 'Invitations ready.'
                  : 'Invitation setup incomplete. Retry.',
              );
            } catch {
              setStatus('Invitation setup incomplete. Retry.');
            } finally {
              setBusy(false);
            }
          })();
        }}
      >
        Start or retry invitation setup
      </button>
      <span role="status">{status}</span>
    </div>
  );
}
