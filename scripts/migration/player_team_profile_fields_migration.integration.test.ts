// @vitest-environment node
/* eslint-disable functional/no-loop-statements, functional/immutable-data -- Isolated SQLite migration test harness. */
import { createClient } from '@libsql/client';
import { sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/libsql';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { MigrateDownArgs, MigrateUpArgs } from '@payloadcms/db-sqlite';
import { afterEach, describe, expect, it } from 'vitest';
import {
  down,
  up,
} from '../../migrations/20261219_115000_player_team_profile_fields';

type TestDatabase = ReturnType<typeof drizzle>;
type TestClient = ReturnType<typeof createClient>;
type MigrationRequest = MigrateUpArgs['req'];

const temporaryDirectories: string[] = [];
const clients: TestClient[] = [];

afterEach(() => {
  for (const client of clients.splice(0)) {
    client.close();
  }
  for (const directory of temporaryDirectories.splice(0)) {
    rmSync(directory, { recursive: true, force: true });
  }
});

async function createBaseDatabase(): Promise<TestDatabase> {
  const directory = mkdtempSync(
    join(tmpdir(), 'goldgetters-profile-migration-'),
  );
  temporaryDirectories.push(directory);
  const client = createClient({ url: `file:${join(directory, 'test.db')}` });
  clients.push(client);
  const db = drizzle(client);
  await client.execute('PRAGMA foreign_keys=ON;');
  await db.run(
    sql.raw('CREATE TABLE media (id integer PRIMARY KEY NOT NULL);'),
  );
  await db.run(sql.raw('INSERT INTO media (id) VALUES (101), (102);'));
  await db.run(
    sql.raw(
      'CREATE TABLE players (id integer PRIMARY KEY NOT NULL, name text NOT NULL, status text NOT NULL);',
    ),
  );
  await db.run(
    sql.raw(
      "INSERT INTO players (id, name, status) VALUES (1, 'Bram Example', 'active');",
    ),
  );
  await db.run(
    sql.raw(
      'CREATE TABLE teams (id integer PRIMARY KEY NOT NULL, name text NOT NULL);',
    ),
  );
  await db.run(
    sql.raw("INSERT INTO teams (id, name) VALUES (1, 'ZVC Goldgetters');"),
  );
  return db;
}

function requestWithTransaction(
  transactionId: string | null,
): MigrationRequest {
  return {
    transactionID: Promise.resolve(transactionId),
  } as MigrationRequest;
}

async function columnNames(db: TestDatabase, table: string): Promise<string[]> {
  const result = await db.run(sql.raw(`PRAGMA table_info(\`${table}\`);`));
  return result.rows.map((row) => (row as unknown as { name: string }).name);
}

async function indexNames(db: TestDatabase): Promise<string[]> {
  const result = await db.run(
    sql.raw(
      "SELECT name FROM sqlite_master WHERE type = 'index' AND name NOT LIKE 'sqlite_%' ORDER BY name;",
    ),
  );
  return result.rows.map((row) => (row as unknown as { name: string }).name);
}

function failOnThirdAlter<T extends object>(
  database: T,
  state = { count: 0 },
): T {
  return new Proxy(database, {
    get(target, property, receiver) {
      const member = Reflect.get(target, property, receiver) as unknown;
      if (property === 'transaction' && typeof member === 'function') {
        return (
          callback: (transaction: object) => Promise<unknown>,
          ...options: unknown[]
        ) =>
          member.call(
            target,
            (transaction: object) =>
              callback(failOnThirdAlter(transaction, state)),
            ...options,
          ) as Promise<unknown>;
      }
      if (property === 'run' && typeof member === 'function') {
        return async (query: unknown) => {
          const text = JSON.stringify(query);
          if (text.includes('ALTER TABLE') && text.includes(' ADD ')) {
            state.count += 1;
            if (state.count === 3) {
              throw new Error('Injected mid-migration failure');
            }
          }
          return (member as (value: unknown) => Promise<unknown>).call(
            target,
            query,
          );
        };
      }
      return typeof member === 'function'
        ? (member.bind(target) as unknown)
        : member;
    },
  });
}

describe('20261219_115000_player_team_profile_fields migration', () => {
  it('adds profile columns and indexes cleanly while preserving existing rows', async () => {
    const db = await createBaseDatabase();
    await up({
      db: db as unknown as MigrateUpArgs['db'],
      req: requestWithTransaction(null),
      payload: {} as MigrateUpArgs['payload'],
    });

    expect(await columnNames(db, 'players')).toEqual([
      'id',
      'name',
      'status',
      'photo_id',
      'position',
      'club_role',
      'license_status',
      'joined_at',
      'birth_date',
    ]);
    expect(await columnNames(db, 'teams')).toEqual([
      'id',
      'name',
      'image_id',
      'logo_id',
      'kit_image_id',
    ]);
    expect(await indexNames(db)).toEqual([
      'players_photo_idx',
      'teams_image_idx',
      'teams_kit_image_idx',
      'teams_logo_idx',
    ]);

    const players = await db.run(
      sql.raw('SELECT id, name, status FROM players;'),
    );
    expect(players.rows).toHaveLength(1);
    expect((players.rows[0] as unknown as { name: string }).name).toBe(
      'Bram Example',
    );
  });

  it('rolls back cleanly when interrupted mid-migration without an outer transaction', async () => {
    const db = await createBaseDatabase();
    const faultyDb = failOnThirdAlter(db);

    await expect(
      up({
        db: faultyDb as unknown as MigrateUpArgs['db'],
        req: requestWithTransaction(null),
        payload: {} as MigrateUpArgs['payload'],
      }),
    ).rejects.toThrow('Injected mid-migration failure');

    expect(await columnNames(db, 'players')).toEqual(['id', 'name', 'status']);
    expect(await columnNames(db, 'teams')).toEqual(['id', 'name']);
    expect(await indexNames(db)).toEqual([]);

    // Retry succeeds cleanly after rollback
    await up({
      db: db as unknown as MigrateUpArgs['db'],
      req: requestWithTransaction(null),
      payload: {} as MigrateUpArgs['payload'],
    });
    expect(await columnNames(db, 'players')).toContain('birth_date');
    expect(await indexNames(db)).toContain('teams_logo_idx');
  });

  it('is restart-safe when rerun after partial schema application (bookkeeping failure)', async () => {
    const db = await createBaseDatabase();
    // Simulate a partial non-transactional state where two player columns and one index already exist
    await db.run(
      sql.raw(
        'ALTER TABLE `players` ADD `photo_id` integer REFERENCES `media`(`id`) ON DELETE set null;',
      ),
    );
    await db.run(sql.raw('ALTER TABLE `players` ADD `position` text;'));
    await db.run(
      sql.raw('CREATE INDEX `players_photo_idx` ON `players` (`photo_id`);'),
    );

    await up({
      db: db as unknown as MigrateUpArgs['db'],
      req: requestWithTransaction(null),
      payload: {} as MigrateUpArgs['payload'],
    });
    // Running a second time is also a clean no-op
    await up({
      db: db as unknown as MigrateUpArgs['db'],
      req: requestWithTransaction(null),
      payload: {} as MigrateUpArgs['payload'],
    });

    expect(await columnNames(db, 'players')).toEqual([
      'id',
      'name',
      'status',
      'photo_id',
      'position',
      'club_role',
      'license_status',
      'joined_at',
      'birth_date',
    ]);
    expect(await indexNames(db)).toEqual([
      'players_photo_idx',
      'teams_image_idx',
      'teams_kit_image_idx',
      'teams_logo_idx',
    ]);
  });

  it('refuses destructive rollback when players or teams contain populated profile data', async () => {
    const db = await createBaseDatabase();
    await up({
      db: db as unknown as MigrateUpArgs['db'],
      req: requestWithTransaction(null),
      payload: {} as MigrateUpArgs['payload'],
    });

    await db.run(
      sql.raw("UPDATE players SET birth_date = '1994-05-12' WHERE id = 1;"),
    );

    await expect(
      down({
        db: db as unknown as MigrateDownArgs['db'],
        req: requestWithTransaction(null),
        payload: {} as MigrateDownArgs['payload'],
      }),
    ).rejects.toThrow(/Automatic rollback aborted: players has 1 row/);

    // Verify column and data remain intact
    const row = await db.run(
      sql.raw('SELECT birth_date FROM players WHERE id = 1;'),
    );
    expect(
      (row.rows[0] as unknown as { ['birth_date']: string }).birth_date,
    ).toBe('1994-05-12');

    // Clear player data and populate team data
    await db.run(sql.raw('UPDATE players SET birth_date = NULL WHERE id = 1;'));
    await db.run(sql.raw('UPDATE teams SET logo_id = 102 WHERE id = 1;'));

    await expect(
      down({
        db: db as unknown as MigrateDownArgs['db'],
        req: requestWithTransaction(null),
        payload: {} as MigrateDownArgs['payload'],
      }),
    ).rejects.toThrow(/Automatic rollback aborted: teams has 1 row/);

    // Clear team data, then down succeeds and is idempotent
    await db.run(sql.raw('UPDATE teams SET logo_id = NULL WHERE id = 1;'));
    await down({
      db: db as unknown as MigrateDownArgs['db'],
      req: requestWithTransaction(null),
      payload: {} as MigrateDownArgs['payload'],
    });
    await down({
      db: db as unknown as MigrateDownArgs['db'],
      req: requestWithTransaction(null),
      payload: {} as MigrateDownArgs['payload'],
    });

    expect(await columnNames(db, 'players')).toEqual(['id', 'name', 'status']);
    expect(await columnNames(db, 'teams')).toEqual(['id', 'name']);
    expect(await indexNames(db)).toEqual([]);
  });
});
