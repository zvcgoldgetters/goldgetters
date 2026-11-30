'use client';

import { useEffect, useState } from 'react';

export function Attendees({ id }: { id: string }) {
  const [names, setNames] = useState<string[] | null>(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    fetch(`/api/rsvp-events/${encodeURIComponent(id)}/attendees`, {
      signal: controller.signal,
      credentials: 'same-origin',
      cache: 'no-store',
    })
      .then(async (response) => {
        if (!response.ok) {
          throw new Error('Unavailable');
        }
        const result = (await response.json()) as { names: string[] };
        setNames(result.names);
      })
      .catch((reason: unknown) => {
        if (!(reason instanceof DOMException && reason.name === 'AbortError')) {
          setError(true);
        }
      });
    return () => controller.abort();
  }, [id]);
  if (error) {
    return (
      <p>
        De deelnemerslijst is niet beschikbaar. Meld je aan met een uitgenodigd
        account.
      </p>
    );
  }
  if (!names) {
    return <p>Deelnemers laden…</p>;
  }
  return names.length ? (
    <ul>
      {names.map((name, index) => (
        <li key={`${name}-${index}`}>{name}</li>
      ))}
    </ul>
  ) : (
    <p>Nog geen bevestigde deelnemers.</p>
  );
}
