// @vitest-environment node
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createClient } from '@libsql/client';
import { drizzle } from 'drizzle-orm/libsql';
import { sql } from 'drizzle-orm';
import { expect, it } from 'vitest';
import {
  down,
  up,
} from '../../migrations/20261219_130000_player_photo_import_suppression';
import type { MigrateUpArgs } from '@payloadcms/db-sqlite';

it('preserves existing rows, supports retry and refuses destructive rollback', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'photo-suppression-'));
  const client = createClient({ url: `file:${join(dir, 'test.db')}` });
  const db = drizzle(client);
  const args = {
    db,
    req: { transactionID: undefined },
  } as unknown as MigrateUpArgs;
  try {
    await db.run(
      sql`CREATE TABLE players (id integer primary key, name text, photo_id integer)`,
    );
    await db.run(sql`INSERT INTO players VALUES (1, 'Example', 42)`);
    await up(args);
    await up(args);
    const before = await db.run(sql`SELECT * FROM players`);
    expect(before.rows[0]).toMatchObject({
      name: 'Example',
      photo_id: 42,
      photo_import_suppressed: 0,
    });
    await db.run(sql`UPDATE players SET photo_import_suppressed = 1`);
    await expect(down(args)).rejects.toThrow('Rollback refused');
    expect(
      (await db.run(sql`SELECT photo_import_suppressed FROM players`)).rows[0]
        ?.photo_import_suppressed,
    ).toBe(1);
    await db.run(sql`UPDATE players SET photo_import_suppressed = 0`);
    await down(args);
    const after = await db.run(sql`SELECT * FROM players`);
    expect(after.rows[0]).toMatchObject({ name: 'Example', photo_id: 42 });
    expect(after.rows[0]).not.toHaveProperty('photo_import_suppressed');
  } finally {
    client.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

it('allows the editor to retry after a competing read transaction releases its lock', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'photo-race-'));
  const url = `file:${join(dir, 'test.db')}`;
  const importer = createClient({ url });
  const editor = createClient({ url });
  try {
    await importer.execute(
      'CREATE TABLE players (id INTEGER PRIMARY KEY, photo_id INTEGER, suppressed INTEGER NOT NULL DEFAULT 0)',
    );
    await importer.execute('INSERT INTO players VALUES (1, NULL, 0)');
    const tx = await importer.transaction('read');
    await tx.execute('SELECT * FROM players WHERE id = 1');
    await expect(
      editor.execute('UPDATE players SET suppressed = 1 WHERE id = 1'),
    ).rejects.toThrow(/locked/);
    await tx.rollback();
    await editor.execute('UPDATE players SET suppressed = 1 WHERE id = 1');
    expect(
      (await editor.execute('SELECT * FROM players WHERE id = 1')).rows[0],
    ).toMatchObject({ photo_id: null, suppressed: 1 });
  } finally {
    importer.close();
    editor.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
