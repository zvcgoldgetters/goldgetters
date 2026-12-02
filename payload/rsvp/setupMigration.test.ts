// @vitest-environment node
import { createClient } from '@libsql/client';
import { drizzle } from 'drizzle-orm/libsql';
import { describe, expect, it } from 'vitest';
import { up } from '../../migrations/20261202_120000_rsvp_setup_pending';

describe('RSVP readiness migration', () => {
  it('keeps already-open events ready and requires setup for other matches', async () => {
    const client = createClient({ url: ':memory:' });
    try {
      await client.execute('CREATE TABLE matches (id integer primary key)');
      await client.execute(
        'CREATE TABLE rsvp_events (id integer primary key, match_id integer, invitation_sent_at text)',
      );
      await client.execute('INSERT INTO matches (id) VALUES (1), (2), (3)');
      await client.execute(
        "INSERT INTO rsvp_events (id, match_id, invitation_sent_at) VALUES (1, 1, '2026-01-01T10:00:00Z'), (2, 2, NULL)",
      );
      await up({ db: drizzle(client) } as never);
      const result = await client.execute(
        'SELECT id, rsvp_setup_pending FROM matches ORDER BY id',
      );
      expect(result.rows.map((row) => row.rsvp_setup_pending)).toEqual([
        0, 1, 1,
      ]);
    } finally {
      client.close();
    }
  });
});
