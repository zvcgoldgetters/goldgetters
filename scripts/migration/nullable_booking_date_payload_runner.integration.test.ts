// @vitest-environment node
/* eslint-disable functional/no-loop-statements, functional/immutable-data -- Payload adapters and temporary fixtures are mutated and restored per test. */
import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  symlinkSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Migration, getPayload } from 'payload';
import { sqliteAdapter, sql } from '@payloadcms/db-sqlite';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { migrations } from '../../migrations';

type PayloadInstance = Awaited<ReturnType<typeof getPayload>>;
type DrizzleLike = {
  run: (query: unknown) => Promise<unknown>;
  transaction: (
    callback: (transaction: DrizzleLike) => Promise<unknown>,
    ...options: unknown[]
  ) => Promise<unknown>;
};
type AdapterLike = {
  drizzle: DrizzleLike;
  beginTransaction: (...args: unknown[]) => Promise<string | null>;
};

const activePayloads: PayloadInstance[] = [];
const temporaryDirectories: string[] = [];
const target = migrations.find(
  (migration) =>
    migration.name === '20261213_083215_20261213_nullable_booking_date',
);
if (!target) {
  throw new Error('Nullable booking date migration is missing');
}
const targetIndex = migrations.indexOf(target);

afterEach(async () => {
  vi.restoreAllMocks();
  await Promise.all(
    activePayloads.splice(0).map((payload) => payload.destroy()),
  );
  vi.unstubAllEnvs();
  temporaryDirectories
    .splice(0)
    .forEach((directory) =>
      rmSync(directory, { recursive: true, force: true }),
    );
});

async function createPayload(
  transactionMode: 'disabled' | 'enabled',
): Promise<PayloadInstance> {
  const directory = mkdtempSync(join(tmpdir(), 'goldgetters-booking-runner-'));
  temporaryDirectories.push(directory);
  const migrationDirectory = join(directory, 'migrations');
  mkdirSync(migrationDirectory);
  symlinkSync(
    join(process.cwd(), 'node_modules'),
    join(directory, 'node_modules'),
    'dir',
  );
  const migrationSource = '20261213_083215_20261213_nullable_booking_date';
  ['ts', 'json'].forEach((extension) =>
    copyFileSync(
      join(process.cwd(), 'migrations', `${migrationSource}.${extension}`),
      join(migrationDirectory, `${migrationSource}.${extension}`),
    ),
  );
  vi.stubEnv('DATABASE_URI', `file:${join(directory, 'payload.db')}`);
  vi.stubEnv('PAYLOAD_SECRET', 'synthetic-migration-test-secret');
  vi.stubEnv('PAYLOAD_MIGRATING', 'true');
  vi.stubEnv(
    'PAYLOAD_IMPORT_TRANSACTIONS',
    transactionMode === 'enabled' ? 'true' : 'false',
  );
  vi.resetModules();
  const { getPayload } = await import('payload');
  const { default: config } = await import('../../payload.config');
  const resolvedConfig = await config;
  const runnerConfig = {
    ...resolvedConfig,
    db: sqliteAdapter({
      client: { url: `file:${join(directory, 'payload.db')}` },
      migrationDir: migrationDirectory,
      transactionOptions: transactionMode === 'enabled' ? {} : false,
    }),
  };
  const payload = await getPayload({
    config: runnerConfig as never,
    key: directory,
  });
  activePayloads.push(payload);
  await payload.db.migrate({
    migrations: migrations.slice(0, targetIndex) as unknown as Migration[],
  });
  const drizzle = (payload.db as unknown as AdapterLike).drizzle;
  await drizzle.run(
    sql.raw(
      "INSERT INTO bookings (id, date, category, amount, status, updated_at, created_at) VALUES (500, '2025-01-02', 'synthetic', 45, 'paid', '2025-01-02T00:00:00Z', '2025-01-02T00:00:00Z')",
    ),
  );
  await drizzle.run(
    sql.raw('CREATE INDEX bookings_custom_amount_idx ON bookings (amount);'),
  );
  await drizzle.run(
    sql.raw(
      'CREATE TABLE bookings_trigger_audit (booking_id integer NOT NULL);',
    ),
  );
  await drizzle.run(
    sql.raw(
      'CREATE TRIGGER bookings_custom_update AFTER UPDATE ON bookings BEGIN INSERT INTO bookings_trigger_audit (booking_id) VALUES (NEW.id); END;',
    ),
  );
  await drizzle.run(
    sql.raw('INSERT INTO payload_locked_documents (id) VALUES (700)'),
  );
  await drizzle.run(
    sql.raw(
      "INSERT INTO payload_locked_documents_rels (id, parent_id, path, bookings_id) VALUES (800, 700, 'bookings', 500)",
    ),
  );
  await drizzle.run(
    sql.raw(
      'CREATE TABLE lock_relations_trigger_audit (relation_id integer NOT NULL);',
    ),
  );
  await drizzle.run(
    sql.raw(
      'CREATE TRIGGER payload_locked_documents_rels_custom_update AFTER UPDATE ON payload_locked_documents_rels BEGIN INSERT INTO lock_relations_trigger_audit (relation_id) VALUES (NEW.id); END;',
    ),
  );
  return payload;
}

async function addUnsupportedIncomingReference(
  payload: PayloadInstance,
): Promise<void> {
  const database = (payload.db as unknown as AdapterLike).drizzle;
  await database.run(
    sql.raw(
      'CREATE TABLE bookings_external_refs (id integer PRIMARY KEY, booking_id integer NOT NULL REFERENCES BOOKINGS(id) ON DELETE CASCADE, marker text NOT NULL);',
    ),
  );
  await database.run(
    sql.raw(
      "INSERT INTO bookings_external_refs (id, booking_id, marker) VALUES (900, 500, 'preserve-me');",
    ),
  );
}

async function addUnsupportedLockReference(
  payload: PayloadInstance,
): Promise<void> {
  const database = (payload.db as unknown as AdapterLike).drizzle;
  await database.run(
    sql.raw(
      'CREATE TABLE lock_relation_children (id integer PRIMARY KEY, relation_id integer NOT NULL REFERENCES PAYLOAD_LOCKED_DOCUMENTS_RELS(id) ON DELETE CASCADE, marker text NOT NULL);',
    ),
  );
  await database.run(
    sql.raw(
      "INSERT INTO lock_relation_children (id, relation_id, marker) VALUES (901, 800, 'preserve-lock-child');",
    ),
  );
}

async function renameLockRelationsToMixedCaseCascade(
  payload: PayloadInstance,
): Promise<void> {
  const database = (payload.db as unknown as AdapterLike).drizzle;
  await database.run(
    sql.raw('DROP TRIGGER payload_locked_documents_rels_custom_update;'),
  );
  await database.run(sql.raw('DROP TABLE payload_locked_documents_rels;'));
  await database.run(
    sql.raw(
      'CREATE TABLE PAYLOAD_LOCKED_DOCUMENTS_RELS (' +
        'id integer PRIMARY KEY NOT NULL,' +
        'parent_id integer NOT NULL,' +
        'path text NOT NULL,' +
        'bookings_id integer,' +
        'FOREIGN KEY (parent_id) REFERENCES payload_locked_documents(id) ON DELETE CASCADE,' +
        'FOREIGN KEY (bookings_id) REFERENCES bookings(id) ON DELETE CASCADE' +
        ');',
    ),
  );
  await database.run(
    sql.raw(
      "INSERT INTO PAYLOAD_LOCKED_DOCUMENTS_RELS (id, parent_id, path, bookings_id) VALUES (800, 700, 'bookings', 500);",
    ),
  );
  await database.run(
    sql.raw(
      'CREATE INDEX payload_locked_documents_rels_mixed_case_idx ON PAYLOAD_LOCKED_DOCUMENTS_RELS (bookings_id);',
    ),
  );
  await database.run(
    sql.raw(
      'CREATE TRIGGER payload_locked_documents_rels_custom_update AFTER UPDATE ON PAYLOAD_LOCKED_DOCUMENTS_RELS BEGIN INSERT INTO lock_relations_trigger_audit (relation_id) VALUES (NEW.id); END;',
    ),
  );
}

async function addExtraBookingColumn(
  payload: PayloadInstance,
): Promise<string> {
  const database = (payload.db as unknown as AdapterLike).drizzle;
  await database.run(
    sql.raw('ALTER TABLE bookings ADD COLUMN custom_payload text;'),
  );
  await database.run(
    sql.raw(
      "UPDATE bookings SET custom_payload = 'preserve-extra-column' WHERE id = 500;",
    ),
  );
  return getBookingsDDL(payload);
}

async function addBookingCheckConstraint(
  payload: PayloadInstance,
  nullableDate: boolean,
): Promise<string> {
  const database = (payload.db as unknown as AdapterLike).drizzle;
  const existingObjects = (await database.run(
    sql.raw(
      "SELECT sql FROM sqlite_master WHERE tbl_name = 'bookings' COLLATE NOCASE AND type IN ('index', 'trigger') AND sql IS NOT NULL ORDER BY type, name;",
    ),
  )) as { rows: { sql: string }[] };
  await database.run(
    sql.raw(
      'DELETE FROM payload_locked_documents_rels WHERE bookings_id = 500;',
    ),
  );
  await database.run(
    sql.raw(
      'CREATE TABLE __test_bookings_with_check (' +
        'id integer PRIMARY KEY NOT NULL,' +
        `date text${nullableDate ? '' : ' NOT NULL'},` +
        'category text,amount numeric,status text,season_id integer,player_id integer,match_id integer,note text,' +
        "updated_at text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL," +
        "created_at text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL," +
        'CHECK (amount >= 0),' +
        'FOREIGN KEY (season_id) REFERENCES seasons(id) ON UPDATE no action ON DELETE set null,' +
        'FOREIGN KEY (player_id) REFERENCES players(id) ON UPDATE no action ON DELETE set null,' +
        'FOREIGN KEY (match_id) REFERENCES matches(id) ON UPDATE no action ON DELETE set null' +
        ');',
    ),
  );
  await database.run(
    sql.raw(
      'INSERT INTO __test_bookings_with_check (id, date, category, amount, status, season_id, player_id, match_id, note, updated_at, created_at) ' +
        'SELECT id, date, category, amount, status, season_id, player_id, match_id, note, updated_at, created_at FROM bookings;',
    ),
  );
  await database.run(sql.raw('DROP TABLE bookings;'));
  await database.run(
    sql.raw('ALTER TABLE __test_bookings_with_check RENAME TO bookings;'),
  );
  for (const object of existingObjects.rows) {
    await database.run(sql.raw(object.sql));
  }
  await database.run(
    sql.raw(
      "INSERT INTO payload_locked_documents_rels (id, parent_id, path, bookings_id) VALUES (800, 700, 'bookings', 500);",
    ),
  );
  return getBookingsDDL(payload);
}

async function getBookingsDDL(payload: PayloadInstance): Promise<string> {
  const database = (payload.db as unknown as AdapterLike).drizzle;
  const result = (await database.run(
    sql.raw(
      "SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'bookings' COLLATE NOCASE;",
    ),
  )) as { rows: { sql: string }[] };
  return result.rows[0]?.sql ?? '';
}

function installFailureAfterBookingDrop(payload: PayloadInstance): () => void {
  const adapter = payload.db as unknown as AdapterLike;
  const original = adapter.drizzle;
  const failureState = { dropped: false };
  const wrapRun = (database: DrizzleLike): DrizzleLike =>
    new Proxy(database, {
      get(db, property, receiver) {
        const member = Reflect.get(db, property, receiver) as unknown;
        if (property === 'transaction' && typeof member === 'function') {
          return (
            callback: (transaction: DrizzleLike) => Promise<unknown>,
            ...options: unknown[]
          ) =>
            member.call(
              db,
              (transaction: DrizzleLike) => callback(wrapRun(transaction)),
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
            failureState.dropped = true;
          }
          if (
            failureState.dropped &&
            statement.includes('ALTER TABLE __new_bookings RENAME')
          ) {
            throw new Error('injected runner failure after booking drop');
          }
          return member.call(db, query) as Promise<unknown>;
        };
      },
    });
  adapter.drizzle = wrapRun(original);
  return () => {
    adapter.drizzle = original;
  };
}

async function expectOriginalState(payload: PayloadInstance): Promise<void> {
  const database = (payload.db as unknown as AdapterLike).drizzle;
  const table = (await database.run(
    sql.raw('PRAGMA table_info(bookings)'),
  )) as { rows: { name: string; notnull: number }[] };
  expect(table.rows.find((column) => column.name === 'date')?.notnull).toBe(1);
  const booking = (await database.run(
    sql.raw(
      'SELECT id, date, category, amount, status FROM bookings WHERE id = 500',
    ),
  )) as { rows: Record<string, unknown>[] };
  expect(booking.rows).toEqual([
    {
      id: 500,
      date: '2025-01-02',
      category: 'synthetic',
      amount: 45,
      status: 'paid',
    },
  ]);
  const relation = (await database.run(
    sql.raw(
      'SELECT id, parent_id, path, bookings_id FROM payload_locked_documents_rels WHERE id = 800',
    ),
  )) as { rows: Record<string, unknown>[] };
  expect(relation.rows).toHaveLength(1);
  expect(relation.rows[0]?.['id']).toBe(800);
  expect(relation.rows[0]?.['parent_id']).toBe(700);
  expect(relation.rows[0]?.['path']).toBe('bookings');
  expect(relation.rows[0]?.['bookings_id']).toBe(500);
  const violations = (await database.run(
    sql.raw('PRAGMA foreign_key_check'),
  )) as { rows: unknown[] };
  expect(violations.rows).toHaveLength(0);
  const customObjects = (await database.run(
    sql.raw(
      "SELECT name, type FROM sqlite_master WHERE name IN ('bookings_custom_amount_idx', 'bookings_custom_update', 'payload_locked_documents_rels_custom_update') ORDER BY name;",
    ),
  )) as { rows: { name: string; type: string }[] };
  expect(customObjects.rows).toEqual([
    { name: 'bookings_custom_amount_idx', type: 'index' },
    { name: 'bookings_custom_update', type: 'trigger' },
    {
      name: 'payload_locked_documents_rels_custom_update',
      type: 'trigger',
    },
  ]);
}

async function applyTargetMigration(payload: PayloadInstance): Promise<void> {
  await payload.db.migrate({
    migrations: [target] as unknown as Migration[],
  });
  const database = (payload.db as unknown as AdapterLike).drizzle;
  await database.run(
    sql.raw(
      "UPDATE payload_migrations SET batch = 1 WHERE name <> '20261213_083215_20261213_nullable_booking_date'",
    ),
  );
  await database.run(
    sql.raw(
      "UPDATE payload_migrations SET batch = 2 WHERE name = '20261213_083215_20261213_nullable_booking_date'",
    ),
  );
}

describe('nullable booking date through Payload migration runner', () => {
  it.each(['disabled', 'enabled'] as const)(
    'preserves mixed-case cascading lock relations through up/down in runner mode %s',
    async (transactionMode) => {
      const payload = await createPayload(transactionMode);
      await renameLockRelationsToMixedCaseCascade(payload);
      await applyTargetMigration(payload);
      await expectOriginalStateForNullable(payload);
      await expectCustomTriggersWork(payload);
      const database = (payload.db as unknown as AdapterLike).drizzle;
      const schemaObjects = (await database.run(
        sql.raw(
          "SELECT name, type FROM sqlite_master WHERE name IN ('payload_locked_documents_rels_mixed_case_idx', 'payload_locked_documents_rels_custom_update') ORDER BY name;",
        ),
      )) as { rows: { name: string; type: string }[] };
      expect(schemaObjects.rows).toEqual([
        {
          name: 'payload_locked_documents_rels_custom_update',
          type: 'trigger',
        },
        {
          name: 'payload_locked_documents_rels_mixed_case_idx',
          type: 'index',
        },
      ]);
      await payload.db.migrateDown();
      await expectOriginalState(payload);
      await expectCustomTriggersWork(payload);
      const restored = (await database.run(
        sql.raw(
          'SELECT id, parent_id, path, bookings_id FROM PAYLOAD_LOCKED_DOCUMENTS_RELS WHERE id = 800;',
        ),
      )) as { rows: Record<string, unknown>[] };
      expect(restored.rows).toEqual([
        {
          id: 800,
          ['parent_id']: 700,
          path: 'bookings',
          ['bookings_id']: 500,
        },
      ]);
    },
    120_000,
  );

  it.each(['disabled', 'enabled'] as const)(
    'runs up and down with populated lock references and transactions %s',
    async (transactionMode) => {
      const payload = await createPayload(transactionMode);
      await applyTargetMigration(payload);
      const database = (payload.db as unknown as AdapterLike).drizzle;
      const nullable = (await database.run(
        sql.raw('PRAGMA table_info(bookings)'),
      )) as { rows: { name: string; notnull: number }[] };
      expect(
        nullable.rows.find((column) => column.name === 'date')?.notnull,
      ).toBe(0);
      await expectOriginalStateForNullable(payload);
      await expectCustomTriggersWork(payload);
      await payload.db.migrateDown();
      await expectCustomTriggersWork(payload);
      await expectOriginalState(payload);
    },
    120_000,
  );

  it.each(['disabled', 'enabled'] as const)(
    'rejects cascading children of lock relations without changes on up in runner mode %s',
    async (transactionMode) => {
      const payload = await createPayload(transactionMode);
      await addUnsupportedLockReference(payload);
      const originalDDL = await getBookingsDDL(payload);
      vi.spyOn(process, 'exit').mockImplementation((code) => {
        throw new Error(`Payload migration runner exited ${code}`);
      });
      await expect(
        payload.db.migrate({ migrations: [target] as unknown as Migration[] }),
      ).rejects.toThrow('Payload migration runner exited 1');
      await expectOriginalState(payload);
      expect(await getBookingsDDL(payload)).toBe(originalDDL);
      const database = (payload.db as unknown as AdapterLike).drizzle;
      const child = (await database.run(
        sql.raw(
          'SELECT id, relation_id, marker FROM lock_relation_children WHERE id = 901;',
        ),
      )) as { rows: Record<string, unknown>[] };
      expect(child.rows).toEqual([
        { id: 901, ['relation_id']: 800, marker: 'preserve-lock-child' },
      ]);
    },
    120_000,
  );

  it.each(['disabled', 'enabled'] as const)(
    'rejects cascading children of lock relations without changes on down in runner mode %s',
    async (transactionMode) => {
      const payload = await createPayload(transactionMode);
      await applyTargetMigration(payload);
      await addUnsupportedLockReference(payload);
      const originalDDL = await getBookingsDDL(payload);
      vi.spyOn(process, 'exit').mockImplementation((code) => {
        throw new Error(`Payload migration runner exited ${code}`);
      });
      await expect(payload.db.migrateDown()).rejects.toThrow(
        'Payload migration runner exited 1',
      );
      await expectOriginalStateForNullable(payload);
      expect(await getBookingsDDL(payload)).toBe(originalDDL);
      const database = (payload.db as unknown as AdapterLike).drizzle;
      const child = (await database.run(
        sql.raw(
          'SELECT id, relation_id, marker FROM lock_relation_children WHERE id = 901;',
        ),
      )) as { rows: Record<string, unknown>[] };
      expect(child.rows).toEqual([
        { id: 901, ['relation_id']: 800, marker: 'preserve-lock-child' },
      ]);
    },
    120_000,
  );

  it.each(
    [
      { schemaDrift: 'extra column', addDrift: addExtraBookingColumn },
      {
        schemaDrift: 'extra CHECK constraint',
        addDrift: (payload: PayloadInstance, nullableDate: boolean) =>
          addBookingCheckConstraint(payload, nullableDate),
      },
    ].flatMap((schema) =>
      (['disabled', 'enabled'] as const).map((transactionMode) => ({
        ...schema,
        transactionMode,
      })),
    ),
  )(
    'rejects $schemaDrift before changing data on up in runner mode $transactionMode',
    async ({ addDrift, transactionMode }) => {
      const payload = await createPayload(transactionMode);
      const originalDDL = await addDrift(payload, false);
      vi.spyOn(process, 'exit').mockImplementation((code) => {
        throw new Error(`Payload migration runner exited ${code}`);
      });
      await expect(
        payload.db.migrate({
          migrations: [target] as unknown as Migration[],
        }),
      ).rejects.toThrow('Payload migration runner exited 1');
      await expectOriginalState(payload);
      expect(await getBookingsDDL(payload)).toBe(originalDDL);
      if (originalDDL.includes('custom_payload')) {
        const database = (payload.db as unknown as AdapterLike).drizzle;
        const extraColumn = (await database.run(
          sql.raw('SELECT custom_payload FROM bookings WHERE id = 500;'),
        )) as { rows: Record<string, unknown>[] };
        expect(extraColumn.rows).toEqual([
          { ['custom_payload']: 'preserve-extra-column' },
        ]);
      }
    },
    120_000,
  );

  it.each(
    [
      { schemaDrift: 'extra column', addDrift: addExtraBookingColumn },
      {
        schemaDrift: 'extra CHECK constraint',
        addDrift: (payload: PayloadInstance, nullableDate: boolean) =>
          addBookingCheckConstraint(payload, nullableDate),
      },
    ].flatMap((schema) =>
      (['disabled', 'enabled'] as const).map((transactionMode) => ({
        ...schema,
        transactionMode,
      })),
    ),
  )(
    'rejects $schemaDrift before changing data on down in runner mode $transactionMode',
    async ({ addDrift, transactionMode }) => {
      const payload = await createPayload(transactionMode);
      await applyTargetMigration(payload);
      const originalDDL = await addDrift(payload, true);
      vi.spyOn(process, 'exit').mockImplementation((code) => {
        throw new Error(`Payload migration runner exited ${code}`);
      });
      await expect(payload.db.migrateDown()).rejects.toThrow(
        'Payload migration runner exited 1',
      );
      await expectOriginalStateForNullable(payload);
      expect(await getBookingsDDL(payload)).toBe(originalDDL);
      if (originalDDL.includes('custom_payload')) {
        const database = (payload.db as unknown as AdapterLike).drizzle;
        const extraColumn = (await database.run(
          sql.raw('SELECT custom_payload FROM bookings WHERE id = 500;'),
        )) as { rows: Record<string, unknown>[] };
        expect(extraColumn.rows).toEqual([
          { ['custom_payload']: 'preserve-extra-column' },
        ]);
      }
    },
    120_000,
  );

  it.each(['disabled', 'enabled'] as const)(
    'preserves booking and lock-relation custom schema objects in runner mode %s',
    async (transactionMode) => {
      const payload = await createPayload(transactionMode);
      await applyTargetMigration(payload);
      const database = (payload.db as unknown as AdapterLike).drizzle;
      const objects = (await database.run(
        sql.raw(
          "SELECT name, type FROM sqlite_master WHERE name IN ('bookings_custom_amount_idx', 'bookings_custom_update', 'payload_locked_documents_rels_custom_update') ORDER BY name;",
        ),
      )) as { rows: { name: string; type: string }[] };
      expect(objects.rows).toHaveLength(3);
      await payload.db.migrateDown();
      await expectOriginalState(payload);
    },
    120_000,
  );

  it.each(['disabled', 'enabled'] as const)(
    'rejects unsupported cascading incoming references without changing data or schema on up in runner mode %s',
    async (transactionMode) => {
      const payload = await createPayload(transactionMode);
      await addUnsupportedIncomingReference(payload);
      vi.spyOn(process, 'exit').mockImplementation((code) => {
        throw new Error(`Payload migration runner exited ${code}`);
      });
      await expect(
        payload.db.migrate({ migrations: [target] as unknown as Migration[] }),
      ).rejects.toThrow('Payload migration runner exited 1');
      await expectOriginalState(payload);
      const database = (payload.db as unknown as AdapterLike).drizzle;
      const incoming = (await database.run(
        sql.raw(
          'SELECT id, booking_id, marker FROM bookings_external_refs WHERE id = 900;',
        ),
      )) as { rows: Record<string, unknown>[] };
      expect(incoming.rows).toEqual([
        { id: 900, ['booking_id']: 500, marker: 'preserve-me' },
      ]);
      const migrationRow = (await database.run(
        sql.raw(
          "SELECT COUNT(*) AS count FROM payload_migrations WHERE name = '20261213_083215_20261213_nullable_booking_date';",
        ),
      )) as { rows: { count: number }[] };
      expect(migrationRow.rows[0]?.count).toBe(0);
    },
    120_000,
  );

  it.each(['disabled', 'enabled'] as const)(
    'rejects unsupported cascading incoming references without changing data or schema on down in runner mode %s',
    async (transactionMode) => {
      const payload = await createPayload(transactionMode);
      await applyTargetMigration(payload);
      await addUnsupportedIncomingReference(payload);
      vi.spyOn(process, 'exit').mockImplementation((code) => {
        throw new Error(`Payload migration runner exited ${code}`);
      });
      await expect(payload.db.migrateDown()).rejects.toThrow(
        'Payload migration runner exited 1',
      );
      await expectOriginalStateForNullable(payload);
      const database = (payload.db as unknown as AdapterLike).drizzle;
      const incoming = (await database.run(
        sql.raw(
          'SELECT id, booking_id, marker FROM bookings_external_refs WHERE id = 900;',
        ),
      )) as { rows: Record<string, unknown>[] };
      expect(incoming.rows).toEqual([
        { id: 900, ['booking_id']: 500, marker: 'preserve-me' },
      ]);
      const migrationRow = (await database.run(
        sql.raw(
          "SELECT batch FROM payload_migrations WHERE name = '20261213_083215_20261213_nullable_booking_date';",
        ),
      )) as { rows: { batch: number }[] };
      expect(migrationRow.rows[0]?.batch).toBe(2);
    },
    120_000,
  );

  it.each(['disabled', 'enabled'] as const)(
    'rolls back a runner failure after DROP with transactions %s',
    async (transactionMode) => {
      const payload = await createPayload(transactionMode);
      const restore = installFailureAfterBookingDrop(payload);
      vi.spyOn(process, 'exit').mockImplementation((code) => {
        throw new Error(`Payload migration runner exited ${code}`);
      });
      try {
        await expect(
          payload.db.migrate({
            migrations: [target] as unknown as Migration[],
          }),
        ).rejects.toThrow('Payload migration runner exited 1');
      } finally {
        restore();
      }
      await expectOriginalState(payload);
    },
    120_000,
  );

  it.each(['disabled', 'enabled'] as const)(
    'rolls back a runner failure during down with transactions %s',
    async (transactionMode) => {
      const payload = await createPayload(transactionMode);
      await applyTargetMigration(payload);
      const restore = installFailureAfterBookingDrop(payload);
      vi.spyOn(process, 'exit').mockImplementation((code) => {
        throw new Error(`Payload migration runner exited ${code}`);
      });
      try {
        await expect(payload.db.migrateDown()).rejects.toThrow(
          'Payload migration runner exited 1',
        );
      } finally {
        restore();
      }
      await expectOriginalStateForNullable(payload);
    },
    120_000,
  );

  it.each(['disabled', 'enabled'] as const)(
    'keeps the rollback guard intact in runner mode %s',
    async (transactionMode) => {
      const payload = await createPayload(transactionMode);
      await applyTargetMigration(payload);
      const database = (payload.db as unknown as AdapterLike).drizzle;
      await database.run(
        sql.raw(
          "INSERT INTO bookings (id, date, category, amount, status, updated_at, created_at) VALUES (501, NULL, 'open', 20, 'confirmed', '2025-01-02T00:00:00Z', '2025-01-02T00:00:00Z')",
        ),
      );
      vi.spyOn(process, 'exit').mockImplementation((code) => {
        throw new Error(`Payload migration runner exited ${code}`);
      });
      await expect(payload.db.migrateDown()).rejects.toThrow(
        'Payload migration runner exited 1',
      );
      const nullable = (await database.run(
        sql.raw('PRAGMA table_info(bookings)'),
      )) as { rows: { name: string; notnull: number }[] };
      expect(
        nullable.rows.find((column) => column.name === 'date')?.notnull,
      ).toBe(0);
      await expectOriginalStateForNullable(payload);
    },
    120_000,
  );
});

async function expectOriginalStateForNullable(
  payload: PayloadInstance,
): Promise<void> {
  const database = (payload.db as unknown as AdapterLike).drizzle;
  const columns = (await database.run(
    sql.raw('PRAGMA table_info(bookings)'),
  )) as { rows: { name: string; notnull: number }[] };
  expect(columns.rows.find((column) => column.name === 'date')?.notnull).toBe(
    0,
  );
  const booking = (await database.run(
    sql.raw(
      'SELECT id, date, category, amount, status FROM bookings WHERE id = 500',
    ),
  )) as { rows: Record<string, unknown>[] };
  expect(booking.rows).toEqual([
    {
      id: 500,
      date: '2025-01-02',
      category: 'synthetic',
      amount: 45,
      status: 'paid',
    },
  ]);
  const relation = (await database.run(
    sql.raw(
      'SELECT id, parent_id, path, bookings_id FROM payload_locked_documents_rels WHERE id = 800',
    ),
  )) as { rows: Record<string, unknown>[] };
  expect(relation.rows).toHaveLength(1);
  expect(relation.rows[0]?.['id']).toBe(800);
  expect(relation.rows[0]?.['parent_id']).toBe(700);
  expect(relation.rows[0]?.['path']).toBe('bookings');
  expect(relation.rows[0]?.['bookings_id']).toBe(500);
  const violations = (await database.run(
    sql.raw('PRAGMA foreign_key_check'),
  )) as { rows: unknown[] };
  expect(violations.rows).toHaveLength(0);
  const customObjects = (await database.run(
    sql.raw(
      "SELECT name, type FROM sqlite_master WHERE name IN ('bookings_custom_amount_idx', 'bookings_custom_update', 'payload_locked_documents_rels_custom_update') ORDER BY name;",
    ),
  )) as { rows: { name: string; type: string }[] };
  expect(customObjects.rows).toHaveLength(3);
}

async function expectCustomTriggersWork(
  payload: PayloadInstance,
): Promise<void> {
  const database = (payload.db as unknown as AdapterLike).drizzle;
  await database.run(sql.raw('DELETE FROM bookings_trigger_audit'));
  await database.run(sql.raw('DELETE FROM lock_relations_trigger_audit'));
  await database.run(
    sql.raw('UPDATE bookings SET category = category WHERE id = 500'),
  );
  await database.run(
    sql.raw(
      'UPDATE payload_locked_documents_rels SET path = path WHERE id = 800',
    ),
  );
  const bookingAudit = (await database.run(
    sql.raw('SELECT booking_id FROM bookings_trigger_audit'),
  )) as { rows: Record<string, number>[] };
  const relationAudit = (await database.run(
    sql.raw('SELECT relation_id FROM lock_relations_trigger_audit'),
  )) as { rows: Record<string, number>[] };
  expect(bookingAudit.rows).toEqual([{ ['booking_id']: 500 }]);
  expect(relationAudit.rows).toEqual([{ ['relation_id']: 800 }]);
}
