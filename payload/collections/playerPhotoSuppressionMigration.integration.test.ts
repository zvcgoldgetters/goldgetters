// @vitest-environment node
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createClient } from '@libsql/client';
import { drizzle } from 'drizzle-orm/libsql';
import { sql } from 'drizzle-orm';
import { expect, it } from 'vitest';
import { up } from '../../migrations/20261220_230000_remove_player_photo_suppression';
import type { MigrateUpArgs } from '@payloadcms/db-sqlite';

// Remove the column if the earlier PR revision was already migrated.
it('removes legacy suppression without changing player data and permits rollback', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'photo-forward-'));
  const client = createClient({ url: `file:${join(dir, 'test.db')}` });
  const db = drizzle(client);
  const args = {
    db,
    req: { transactionID: undefined },
  } as unknown as MigrateUpArgs;
  try {
    await db.run(
      sql`CREATE TABLE players (id integer primary key, photo_id integer, photo_import_suppressed integer NOT NULL DEFAULT 0)`,
    );
    await db.run(sql`INSERT INTO players VALUES (1, 42, 1)`);
    await up(args);
    await up(args);
    expect((await db.run(sql`SELECT * FROM players`)).rows[0]).toMatchObject({
      id: 1,
      photo_id: 42,
    });
    expect(
      (await db.run(sql`PRAGMA table_info(players)`)).rows.some(
        (row) => row.name === 'photo_import_suppressed',
      ),
    ).toBe(false);
    const forward =
      await import('../../migrations/20261220_230000_remove_player_photo_suppression');
    await forward.down(args);
    expect(
      (await db.run(sql`SELECT photo_import_suppressed FROM players`)).rows[0]
        ?.photo_import_suppressed,
    ).toBe(0);
  } finally {
    client.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
