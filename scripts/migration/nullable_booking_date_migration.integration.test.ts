// @vitest-environment node
/* eslint-disable functional/no-loop-statements, functional/immutable-data, prefer-template -- This isolated SQLite integration harness mutates fixture lifecycle state and composes readable SQL for test fixtures. */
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
} from '../../migrations/20261213_083215_20261213_nullable_booking_date';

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

async function createDatabase(nullableDate = false): Promise<TestDatabase> {
  const directory = mkdtempSync(
    join(tmpdir(), 'goldgetters-booking-migration-'),
  );
  temporaryDirectories.push(directory);
  const client = createClient({ url: `file:${join(directory, 'test.db')}` });
  clients.push(client);
  const db = drizzle(client);
  await client.execute('PRAGMA foreign_keys=ON;');
  await db.run(sql.raw('CREATE TABLE seasons (id integer PRIMARY KEY);'));
  await db.run(sql.raw('CREATE TABLE players (id integer PRIMARY KEY);'));
  await db.run(sql.raw('CREATE TABLE matches (id integer PRIMARY KEY);'));
  await db.run(sql.raw('INSERT INTO seasons (id) VALUES (10);'));
  await db.run(sql.raw('INSERT INTO players (id) VALUES (20);'));
  await db.run(sql.raw('INSERT INTO matches (id) VALUES (30);'));
  await db.run(
    sql.raw(
      'CREATE TABLE bookings (id integer PRIMARY KEY NOT NULL, date text' +
        (nullableDate ? '' : ' NOT NULL') +
        ', category text, amount numeric, status text, season_id integer, ' +
        'player_id integer, match_id integer, note text, ' +
        "updated_at text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL, " +
        "created_at text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL, " +
        'FOREIGN KEY (season_id) REFERENCES seasons(id) ON UPDATE no action ON DELETE SET NULL, ' +
        'FOREIGN KEY (player_id) REFERENCES players(id) ON UPDATE no action ON DELETE SET NULL, ' +
        'FOREIGN KEY (match_id) REFERENCES matches(id) ON UPDATE no action ON DELETE SET NULL);',
    ),
  );
  await db.run(
    sql.raw(
      "INSERT INTO bookings VALUES (500, '2025-01-02', 'Lidgeld', 45, 'paid', 10, 20, 30, 'synthetic', '2025-01-02T00:00:00Z', '2025-01-02T00:00:00Z');",
    ),
  );
  await db.run(
    sql.raw(
      'CREATE TABLE payload_locked_documents (id integer PRIMARY KEY NOT NULL);',
    ),
  );
  await db.run(
    sql.raw('INSERT INTO payload_locked_documents (id) VALUES (700);'),
  );
  await db.run(
    sql.raw(
      'CREATE TABLE payload_locked_documents_rels (id integer PRIMARY KEY NOT NULL, parent_id integer NOT NULL, path text NOT NULL, bookings_id integer, FOREIGN KEY (parent_id) REFERENCES payload_locked_documents(id) ON DELETE CASCADE, FOREIGN KEY (bookings_id) REFERENCES bookings(id));',
    ),
  );
  await db.run(
    sql.raw(
      "INSERT INTO payload_locked_documents_rels (id, parent_id, path, bookings_id) VALUES (800, 700, 'bookings', 500);",
    ),
  );
  await db.run(
    sql.raw(
      'CREATE INDEX payload_locked_documents_rels_bookings_id_idx ON payload_locked_documents_rels (bookings_id);',
    ),
  );
  await db.run(
    sql.raw('CREATE INDEX bookings_season_idx ON bookings (season_id);'),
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

function failAfterDrop<T extends object>(
  database: T,
  failureState = { droppedBookings: false },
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
              callback(failAfterDrop(transaction, failureState)),
            ...options,
          ) as Promise<unknown>;
      }
      if (property !== 'run' || typeof member !== 'function') {
        return member;
      }
      return (query: { queryChunks?: { value?: string[] }[] }) => {
        const statement = (query.queryChunks ?? [])
          .flatMap((chunk) => chunk.value ?? [])
          .join('');
        if (statement.includes('DROP TABLE bookings')) {
          failureState.droppedBookings = true;
        }
        if (
          failureState.droppedBookings &&
          statement.includes('ALTER TABLE __new_bookings RENAME')
        ) {
          throw new Error('injected failure after dropping bookings');
        }
        return member.call(target, query) as Promise<unknown>;
      };
    },
  });
}

function migrationDatabase(database: object): TestDatabase {
  return database as unknown as TestDatabase;
}

async function runUp(
  db: TestDatabase,
  transactionMode: 'disabled' | 'enabled',
  failing = false,
): Promise<void> {
  if (transactionMode === 'enabled') {
    await db.transaction((transaction) =>
      up({
        db: migrationDatabase(
          failing ? failAfterDrop(transaction) : transaction,
        ),
        payload: {} as MigrateUpArgs['payload'],
        req: requestWithTransaction('outer-transaction'),
      }),
    );
    return;
  }
  await up({
    db: migrationDatabase(failing ? failAfterDrop(db) : db),
    payload: {} as MigrateUpArgs['payload'],
    req: requestWithTransaction(null),
  });
}

async function runDown(
  db: TestDatabase,
  transactionMode: 'disabled' | 'enabled',
  failing = false,
): Promise<void> {
  if (transactionMode === 'enabled') {
    await db.transaction((transaction) =>
      down({
        db: migrationDatabase(
          failing ? failAfterDrop(transaction) : transaction,
        ),
        payload: {} as MigrateDownArgs['payload'],
        req: requestWithTransaction('outer-transaction'),
      }),
    );
    return;
  }
  await down({
    db: migrationDatabase(failing ? failAfterDrop(db) : db),
    payload: {} as MigrateDownArgs['payload'],
    req: requestWithTransaction(null),
  });
}

async function expectBookingPreserved(
  db: TestDatabase,
  dateRequired: boolean,
): Promise<void> {
  const columns = await db.run(sql.raw('PRAGMA table_info(bookings);'));
  const dateColumn = columns.rows.find((column) => column.name === 'date') as
    { notnull: number } | undefined;
  expect(dateColumn?.notnull).toBe(dateRequired ? 1 : 0);
  const booking = await db.run(
    sql.raw(
      'SELECT id, date, category, amount, status, season_id, player_id, match_id FROM bookings;',
    ),
  );
  expect(booking.rows).toHaveLength(1);
  expect(booking.rows[0]).toMatchObject({
    id: 500,
    date: '2025-01-02',
    category: 'Lidgeld',
    amount: 45,
    status: 'paid',
    ['season_id']: 10,
    ['player_id']: 20,
    ['match_id']: 30,
  });
  const lockRelation = await db.run(
    sql.raw(
      'SELECT id, parent_id, path, bookings_id FROM payload_locked_documents_rels;',
    ),
  );
  expect(lockRelation.rows).toEqual([
    expect.objectContaining({ id: 800, path: 'bookings' }),
  ]);
  expect(lockRelation.rows[0]?.['parent_id']).toBe(700);
  expect(lockRelation.rows[0]?.['bookings_id']).toBe(500);
  const relationIndexes = await db.run(
    sql.raw(
      "SELECT name FROM sqlite_master WHERE type = 'index' AND tbl_name = 'payload_locked_documents_rels';",
    ),
  );
  expect(relationIndexes.rows).toContainEqual({
    name: 'payload_locked_documents_rels_bookings_id_idx',
  });
  const foreignKeyViolations = await db.run(
    sql.raw('PRAGMA foreign_key_check;'),
  );
  expect(foreignKeyViolations.rows).toHaveLength(0);
  const temporaryTable = await db.run(
    sql.raw(
      "SELECT COUNT(*) AS count FROM sqlite_master WHERE type='table' AND name='__new_bookings';",
    ),
  );
  expect(temporaryTable.rows[0]?.count).toBe(0);
}

describe('nullable booking date migration atomicity', () => {
  it.each(['disabled', 'enabled'] as const)(
    'upgrades existing booking references with transactions %s',
    async (transactionMode) => {
      const db = await createDatabase();
      await runUp(db, transactionMode);
      await expectBookingPreserved(db, false);
    },
  );

  it.each(['disabled', 'enabled'] as const)(
    'rolls back a failed upgrade after DROP with transactions %s',
    async (transactionMode) => {
      const db = await createDatabase();
      await expect(runUp(db, transactionMode, true)).rejects.toThrow(
        'injected failure after dropping bookings',
      );
      await expectBookingPreserved(db, true);
    },
  );

  it.each(['disabled', 'enabled'] as const)(
    'rolls back the migration with existing booking references using transactions %s',
    async (transactionMode) => {
      const db = await createDatabase();
      await runUp(db, transactionMode);
      await runDown(db, transactionMode);
      await expectBookingPreserved(db, true);
    },
  );

  it.each(['disabled', 'enabled'] as const)(
    'restores the nullable schema and booking after a failed rollback with transactions %s',
    async (transactionMode) => {
      const db = await createDatabase();
      await runUp(db, transactionMode);
      await expect(runDown(db, transactionMode, true)).rejects.toThrow(
        'injected failure after dropping bookings',
      );
      await expectBookingPreserved(db, false);
    },
  );
});
