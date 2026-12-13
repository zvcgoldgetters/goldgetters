// @vitest-environment node
/* eslint-disable functional/no-loop-statements, functional/immutable-data -- Isolated Payload fixtures and test cleanup are intentionally mutable. */
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
} from 'node:fs';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Migration, getPayload } from 'payload';
import { sqliteAdapter, sql } from '@payloadcms/db-sqlite';
import sharp from 'sharp';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { migrations } from '../../migrations';

type PayloadInstance = Awaited<ReturnType<typeof getPayload>>;
type Database = {
  run: (query: unknown) => Promise<unknown>;
};
type Adapter = { drizzle: Database };

const migrationName = '20261213_184630_native_media_image_sizes';
const target = migrations.find((migration) => migration.name === migrationName);
if (!target) {
  throw new Error('Native media image sizes migration is missing');
}
const imageSizeMigration = target;
const targetIndex = migrations.indexOf(target);
const activePayloads: PayloadInstance[] = [];
const temporaryDirectories: string[] = [];
const derivativeWidths = [480, 960, 1600] as const;
const derivativeFields = [
  ['url', 'text'],
  ['width', 'numeric'],
  ['height', 'numeric'],
  ['mime_type', 'text'],
  ['filesize', 'numeric'],
  ['filename', 'text'],
] as const;

const alteredColumnDefinitions = [
  {
    label: 'generated hidden column',
    definition: "text GENERATED ALWAYS AS ('synthetic') VIRTUAL",
    hidden: 2,
    notnull: 0,
    defaultValue: null,
  },
  {
    label: 'not-null column with default',
    definition: "text NOT NULL DEFAULT 'synthetic'",
    hidden: 0,
    notnull: 1,
    defaultValue: "'synthetic'",
  },
  {
    label: 'column with a default',
    definition: "text DEFAULT 'synthetic'",
    hidden: 0,
    notnull: 0,
    defaultValue: "'synthetic'",
  },
  {
    label: 'column with a check constraint',
    definition: 'text CHECK ("sizes_w480_url" <> \'synthetic\')',
    hidden: 0,
    notnull: 0,
    defaultValue: null,
  },
] as const;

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
): Promise<{ mediaDirectory: string; payload: PayloadInstance }> {
  const directory = mkdtempSync(join(tmpdir(), 'goldgetters-media-migration-'));
  temporaryDirectories.push(directory);
  const migrationDirectory = join(directory, 'migrations');
  const mediaDirectory = join(directory, 'media');
  mkdirSync(migrationDirectory);
  mkdirSync(mediaDirectory);
  symlinkSync(
    join(process.cwd(), 'node_modules'),
    join(directory, 'node_modules'),
    'dir',
  );
  copyFileSync(
    join(process.cwd(), 'migrations', `${migrationName}.ts`),
    join(migrationDirectory, `${migrationName}.ts`),
  );
  vi.stubEnv('DATABASE_URI', `file:${join(directory, 'payload.db')}`);
  vi.stubEnv('PAYLOAD_SECRET', 'synthetic-media-migration-test-secret');
  vi.stubEnv('PAYLOAD_MIGRATING', 'true');
  vi.stubEnv(
    'PAYLOAD_IMPORT_TRANSACTIONS',
    transactionMode === 'enabled' ? 'true' : 'false',
  );
  vi.resetModules();
  const { getPayload } = await import('payload');
  const { default: config } = await import('../../payload.config');
  const resolvedConfig = await config;
  const collections = resolvedConfig.collections.map((collection) => {
    if (collection.slug !== 'media') {
      return collection;
    }
    if (!collection.upload || typeof collection.upload !== 'object') {
      throw new Error('Media upload collection configuration is missing');
    }
    return {
      ...collection,
      upload: { ...collection.upload, staticDir: mediaDirectory },
    };
  });
  const payload = await getPayload({
    config: {
      ...resolvedConfig,
      collections,
      db: sqliteAdapter({
        client: { url: `file:${join(directory, 'payload.db')}` },
        migrationDir: migrationDirectory,
        transactionOptions: transactionMode === 'enabled' ? {} : false,
      }),
    } as never,
    key: directory,
  });
  activePayloads.push(payload);
  await payload.db.migrate({
    migrations: migrations.slice(0, targetIndex) as unknown as Migration[],
  });
  return { mediaDirectory, payload };
}

function database(payload: PayloadInstance): Database {
  return (payload.db as unknown as Adapter).drizzle;
}

async function runTargetUp(payload: PayloadInstance): Promise<void> {
  await payload.db.migrate({ migrations: [target] as unknown as Migration[] });
}

async function runTargetUpFailingAfterFirstColumn(
  payload: PayloadInstance,
): Promise<boolean> {
  const failureState = { firstColumnAdded: false, failureInjected: false };

  const instrumentDatabase = (db: object): object =>
    new Proxy(db, {
      get(targetDb, property) {
        if (property === 'run') {
          const run = Reflect.get(targetDb, property) as (
            query: unknown,
            ...args: unknown[]
          ) => Promise<unknown>;
          return async (query: unknown, ...args: unknown[]) => {
            const chunks = (
              query as {
                queryChunks?: { value?: unknown[] }[];
              }
            ).queryChunks;
            const statement = chunks
              ?.map((chunk) =>
                Array.isArray(chunk.value) ? chunk.value.join('') : '',
              )
              .join('');
            if (/^\s*ALTER TABLE\s+"media"\s+ADD\s/i.test(statement ?? '')) {
              if (failureState.firstColumnAdded) {
                failureState.failureInjected = true;
                throw new Error(
                  'forced failure after first media image-size column was added',
                );
              }
              const result = await run.call(targetDb, query, ...args);
              failureState.firstColumnAdded = true;
              return result;
            }
            return run.call(targetDb, query, ...args);
          };
        }
        if (property === 'transaction') {
          const transaction = Reflect.get(targetDb, property) as (
            callback: (transactionDb: object) => Promise<unknown>,
            ...args: unknown[]
          ) => Promise<unknown>;
          return (
            callback: (transactionDb: object) => Promise<unknown>,
            ...args: unknown[]
          ) =>
            transaction.call(
              targetDb,
              (transactionDb) => callback(instrumentDatabase(transactionDb)),
              ...args,
            );
        }
        const value: unknown = Reflect.get(targetDb, property, targetDb);
        return typeof value === 'function'
          ? (...args: unknown[]) =>
              (value as (...callArgs: unknown[]) => unknown).apply(
                targetDb,
                args,
              )
          : value;
      },
    });

  const failingMigration = {
    ...target,
    up: (args: unknown) => {
      const migrationArgs = args as { db: object };
      return imageSizeMigration.up({
        ...migrationArgs,
        db: instrumentDatabase(migrationArgs.db),
      } as never);
    },
  } as Migration;

  await expectRunnerFailure(() =>
    payload.db.migrate({ migrations: [failingMigration] }),
  );
  return failureState.firstColumnAdded && failureState.failureInjected;
}

async function expectRunnerFailure(operation: () => Promise<unknown>) {
  const exit = vi.spyOn(process, 'exit').mockImplementation((code) => {
    throw new Error(`Payload migration runner exited ${code}`);
  });
  try {
    await expect(operation()).rejects.toThrow(
      'Payload migration runner exited 1',
    );
  } finally {
    exit.mockRestore();
  }
}

function failNextMigrationBookkeepingWrite(
  payload: PayloadInstance,
  method: 'create' | 'delete',
): { restore: () => void; failed: () => boolean } {
  const methods = payload as unknown as Record<
    string,
    (...args: unknown[]) => Promise<unknown>
  >;
  const original = methods[method];
  if (!original) {
    throw new Error(`Payload ${method} method is unavailable`);
  }
  const state = { didFail: false };
  methods[method] = async (...args) => {
    const options = args[0] as { collection?: string } | undefined;
    if (!state.didFail && options?.collection === 'payload-migrations') {
      state.didFail = true;
      throw new Error('forced migration bookkeeping write failure');
    }
    return original.apply(payload, args);
  };
  return {
    restore: () => {
      methods[method] = original;
    },
    failed: () => state.didFail,
  };
}

async function mediaColumns(payload: PayloadInstance): Promise<Set<string>> {
  const result = (await database(payload).run(
    sql.raw('PRAGMA table_info("media")'),
  )) as { rows: { name: string }[] };
  return new Set(result.rows.map((row) => row.name));
}

type AlteredColumnDefinition = (typeof alteredColumnDefinitions)[number];

async function mediaColumnMetadata(
  payload: PayloadInstance,
): Promise<
  Map<string, { defaultValue: string | null; hidden: number; notnull: number }>
> {
  const result = (await database(payload).run(
    sql.raw('PRAGMA table_xinfo("media")'),
  )) as { rows: Record<string, unknown>[] };
  const rows = result.rows.map((row) => {
    const name = row.name;
    const defaultValue = row['dflt_value'];
    const hidden = row.hidden;
    const notnull = row.notnull;
    if (
      typeof name !== 'string' ||
      (typeof defaultValue !== 'string' && defaultValue !== null) ||
      typeof hidden !== 'number' ||
      typeof notnull !== 'number'
    ) {
      throw new Error('SQLite returned unexpected media column metadata');
    }
    return [name, { defaultValue, hidden, notnull }] as const;
  });
  return new Map(rows);
}

async function installImageSizeSchema(
  payload: PayloadInstance,
  altered?: AlteredColumnDefinition,
): Promise<void> {
  for (const width of derivativeWidths) {
    for (const [field, type] of derivativeFields) {
      const name = `sizes_w${width}_${field}`;
      const definition =
        altered && name === 'sizes_w480_url' ? altered.definition : type;
      await database(payload).run(
        sql.raw(`ALTER TABLE "media" ADD "${name}" ${definition};`),
      );
    }
  }
  for (const width of derivativeWidths) {
    await database(payload).run(
      sql.raw(
        `CREATE INDEX "media_sizes_w${width}_sizes_w${width}_filename_idx" ON "media" ("sizes_w${width}_filename");`,
      ),
    );
  }
}

async function removeImageSizeSchema(payload: PayloadInstance): Promise<void> {
  for (const width of [...derivativeWidths].reverse()) {
    await database(payload).run(
      sql.raw(
        `DROP INDEX "media_sizes_w${width}_sizes_w${width}_filename_idx";`,
      ),
    );
  }
  for (const width of [...derivativeWidths].reverse()) {
    for (const [field] of [...derivativeFields].reverse()) {
      await database(payload).run(
        sql.raw(`ALTER TABLE "media" DROP COLUMN "sizes_w${width}_${field}";`),
      );
    }
  }
}

async function addGeneratedImageSizeColumn(
  payload: PayloadInstance,
): Promise<void> {
  await database(payload).run(
    sql.raw(
      'ALTER TABLE "media" ADD "sizes_w480_url" text GENERATED ALWAYS AS (\'synthetic\') VIRTUAL;',
    ),
  );
}

async function expectAllImageSizeColumnsInTableXinfo(
  payload: PayloadInstance,
): Promise<void> {
  const columns = await mediaColumnMetadata(payload);
  for (const width of derivativeWidths) {
    for (const [field] of derivativeFields) {
      expect(columns.has(`sizes_w${width}_${field}`)).toBe(true);
    }
  }
}

async function migrationRows(payload: PayloadInstance): Promise<number> {
  const result = (await database(payload).run(
    sql.raw(
      `SELECT COUNT(*) AS count FROM "payload_migrations" WHERE "name" = '${migrationName}'`,
    ),
  )) as { rows: { count: number }[] };
  return result.rows[0]?.count ?? 0;
}

async function expectImageSizeColumns(
  payload: PayloadInstance,
  present: boolean,
): Promise<void> {
  const columns = await mediaColumns(payload);
  for (const width of [480, 960, 1600]) {
    for (const field of [
      'url',
      'width',
      'height',
      'mime_type',
      'filesize',
      'filename',
    ]) {
      expect(columns.has(`sizes_w${width}_${field}`)).toBe(present);
    }
  }
}

async function expectVariantIndexes(
  payload: PayloadInstance,
  present: boolean,
): Promise<void> {
  const result = (await database(payload).run(
    sql.raw(
      "SELECT name FROM sqlite_master WHERE type = 'index' AND name LIKE 'media_sizes_w%_filename_idx' ORDER BY name",
    ),
  )) as { rows: { name: string }[] };
  expect(result.rows).toHaveLength(present ? 3 : 0);
}

async function applyFailureAndRetryUp(payload: PayloadInstance): Promise<void> {
  expect(await runTargetUpFailingAfterFirstColumn(payload)).toBe(true);
  await expectImageSizeColumns(payload, false);
  await expectVariantIndexes(payload, false);
  expect(await migrationRows(payload)).toBe(0);

  await runTargetUp(payload);
  await expectImageSizeColumns(payload, true);
  await expectVariantIndexes(payload, true);
  expect(await migrationRows(payload)).toBe(1);
}

async function applyFailureAndRetryDown(
  payload: PayloadInstance,
): Promise<void> {
  await database(payload).run(
    sql.raw(
      'CREATE VIEW native_media_sizes_rollback_blocker AS SELECT "sizes_w960_filename" FROM "media";',
    ),
  );
  await expectRunnerFailure(() => payload.db.migrateDown());
  await expectImageSizeColumns(payload, true);
  await expectVariantIndexes(payload, true);
  expect(await migrationRows(payload)).toBe(1);

  await database(payload).run(
    sql.raw('DROP VIEW native_media_sizes_rollback_blocker;'),
  );
  await payload.db.migrateDown();
  await expectImageSizeColumns(payload, false);
  await expectVariantIndexes(payload, false);
  expect(await migrationRows(payload)).toBe(0);
}

function hashFile(path: string): string {
  return createHash('sha256').update(readFileSync(path)).digest('hex');
}

async function syntheticPng() {
  return sharp({
    create: {
      width: 2000,
      height: 1000,
      channels: 3,
      // Sharp's RGB input uses these three required property names.
      // eslint-disable-next-line id-length
      background: { r: 27, g: 91, b: 143 },
    },
  })
    .png()
    .toBuffer();
}

async function expectPopulatedRollbackFailsClosed(
  payload: PayloadInstance,
  mediaDirectory: string,
): Promise<void> {
  const source = await syntheticPng();
  const uploaded = await payload.create({
    collection: 'media',
    data: { alt: 'Synthetic migration rollback fixture', legacyFileId: 9001 },
    file: {
      data: source,
      mimetype: 'image/png',
      name: 'synthetic-rollback.png',
      size: source.byteLength,
    },
    overrideAccess: true,
  });
  const sizes = uploaded.sizes as Record<string, { filename?: string }>;
  const originalFilename: unknown = uploaded.filename;
  if (typeof originalFilename !== 'string') {
    throw new Error('Payload upload did not return an original filename');
  }
  const storedPaths = [
    originalFilename,
    sizes.w480?.filename,
    sizes.w960?.filename,
    sizes.w1600?.filename,
  ].filter((filename): filename is string => typeof filename === 'string');
  const storedHashes = storedPaths.map((filename) =>
    hashFile(join(mediaDirectory, filename)),
  );
  const references = (await database(payload).run(
    sql.raw(
      `SELECT filename, url, sizes_w480_filename, sizes_w480_url, sizes_w960_filename, sizes_w960_url, sizes_w1600_filename, sizes_w1600_url FROM media WHERE id = ${uploaded.id}`,
    ),
  )) as { rows: Record<string, unknown>[] };
  expect(references.rows).toHaveLength(1);

  await expectRunnerFailure(() => payload.db.migrateDown());

  const preserved = (await database(payload).run(
    sql.raw(
      `SELECT filename, url, sizes_w480_filename, sizes_w480_url, sizes_w960_filename, sizes_w960_url, sizes_w1600_filename, sizes_w1600_url FROM media WHERE id = ${uploaded.id}`,
    ),
  )) as { rows: Record<string, unknown>[] };
  expect(preserved.rows).toEqual(references.rows);
  expect(await migrationRows(payload)).toBe(1);
  await expectImageSizeColumns(payload, true);
  for (const [index, filename] of storedPaths.entries()) {
    const path = join(mediaDirectory, filename);
    expect(existsSync(path)).toBe(true);
    expect(hashFile(path)).toBe(storedHashes[index]);
  }
}

describe('native media image size migration recovery through Payload', () => {
  it.each(['disabled', 'enabled'] as const)(
    'does not mistake a generated derivative column for an absent schema in up or down with transactions %s',
    async (transactionMode) => {
      const { payload } = await createPayload(transactionMode);
      await addGeneratedImageSizeColumn(payload);
      await expectRunnerFailure(() => runTargetUp(payload));
      expect(
        (await mediaColumnMetadata(payload)).get('sizes_w480_url'),
      ).toEqual({
        defaultValue: null,
        hidden: 2,
        notnull: 0,
      });
      expect(await migrationRows(payload)).toBe(0);

      await database(payload).run(
        sql.raw('ALTER TABLE "media" DROP COLUMN "sizes_w480_url";'),
      );
      await runTargetUp(payload);
      await removeImageSizeSchema(payload);
      await addGeneratedImageSizeColumn(payload);
      await expectRunnerFailure(() => payload.db.migrateDown());
      expect(
        (await mediaColumnMetadata(payload)).get('sizes_w480_url'),
      ).toEqual({
        defaultValue: null,
        hidden: 2,
        notnull: 0,
      });
      expect(await migrationRows(payload)).toBe(1);

      await database(payload).run(
        sql.raw('ALTER TABLE "media" DROP COLUMN "sizes_w480_url";'),
      );
      await payload.db.migrateDown();
      expect(await migrationRows(payload)).toBe(0);
    },
    120_000,
  );

  it.each(['disabled', 'enabled'] as const)(
    'rejects altered derivative column definitions during up recovery with transactions %s',
    async (transactionMode) => {
      const { payload } = await createPayload(transactionMode);
      for (const altered of alteredColumnDefinitions) {
        await installImageSizeSchema(payload, altered);
        await expectRunnerFailure(() => runTargetUp(payload));
        expect(await migrationRows(payload)).toBe(0);
        await expectAllImageSizeColumnsInTableXinfo(payload);
        await expectVariantIndexes(payload, true);
        expect(
          (await mediaColumnMetadata(payload)).get('sizes_w480_url'),
        ).toEqual({
          defaultValue: altered.defaultValue,
          hidden: altered.hidden,
          notnull: altered.notnull,
        });
        await removeImageSizeSchema(payload);
      }

      await runTargetUp(payload);
      expect(await migrationRows(payload)).toBe(1);
    },
    120_000,
  );

  it.each(['disabled', 'enabled'] as const)(
    'rejects altered derivative column definitions during down recovery with transactions %s',
    async (transactionMode) => {
      const { payload } = await createPayload(transactionMode);
      await runTargetUp(payload);
      for (const [index, altered] of alteredColumnDefinitions.entries()) {
        await removeImageSizeSchema(payload);
        await installImageSizeSchema(payload, altered);
        await expectRunnerFailure(() => payload.db.migrateDown());
        expect(await migrationRows(payload)).toBe(1);
        await expectAllImageSizeColumnsInTableXinfo(payload);
        await expectVariantIndexes(payload, true);
        expect(
          (await mediaColumnMetadata(payload)).get('sizes_w480_url'),
        ).toEqual({
          defaultValue: altered.defaultValue,
          hidden: altered.hidden,
          notnull: altered.notnull,
        });

        await removeImageSizeSchema(payload);
        await payload.db.migrateDown();
        expect(await migrationRows(payload)).toBe(0);
        if (index < alteredColumnDefinitions.length - 1) {
          await runTargetUp(payload);
        }
      }
    },
    120_000,
  );

  it.each(['disabled', 'enabled'] as const)(
    'fails closed on ambiguous up and down schema states with Payload transactions %s',
    async (transactionMode) => {
      const { payload } = await createPayload(transactionMode);
      await database(payload).run(
        sql.raw('ALTER TABLE "media" ADD "sizes_w480_url" text;'),
      );
      await expectRunnerFailure(() => runTargetUp(payload));
      const partialColumns = await mediaColumns(payload);
      expect(partialColumns.has('sizes_w480_url')).toBe(true);
      expect(partialColumns.has('sizes_w480_width')).toBe(false);
      expect(await migrationRows(payload)).toBe(0);

      await database(payload).run(
        sql.raw('ALTER TABLE "media" DROP COLUMN "sizes_w480_url";'),
      );
      await runTargetUp(payload);
      await database(payload).run(
        sql.raw('DROP INDEX "media_sizes_w480_sizes_w480_filename_idx";'),
      );
      await expectRunnerFailure(() => payload.db.migrateDown());
      await expectImageSizeColumns(payload, true);
      expect(await migrationRows(payload)).toBe(1);
      const partialIndexes = (await database(payload).run(
        sql.raw(
          "SELECT name FROM sqlite_master WHERE type = 'index' AND name LIKE 'media_sizes_w%_filename_idx'",
        ),
      )) as { rows: { name: string }[] };
      expect(partialIndexes.rows).toHaveLength(2);

      await database(payload).run(
        sql.raw(
          'CREATE INDEX "media_sizes_w480_sizes_w480_filename_idx" ON "media" ("sizes_w480_filename");',
        ),
      );
      await payload.db.migrateDown();
      await expectImageSizeColumns(payload, false);
      expect(await migrationRows(payload)).toBe(0);
    },
    120_000,
  );

  it.each(['disabled', 'enabled'] as const)(
    'recovers an up migration when Payload bookkeeping fails after the schema change with transactions %s',
    async (transactionMode) => {
      const { payload } = await createPayload(transactionMode);
      const failure = failNextMigrationBookkeepingWrite(payload, 'create');
      await expectRunnerFailure(() => runTargetUp(payload));
      failure.restore();
      expect(failure.failed()).toBe(true);

      // The enabled runner transaction rolls the schema back; the disabled
      // runner leaves the migration's own schema transaction committed.
      await expectImageSizeColumns(payload, transactionMode === 'disabled');
      expect(await migrationRows(payload)).toBe(0);

      await runTargetUp(payload);
      await expectImageSizeColumns(payload, true);
      await expectVariantIndexes(payload, true);
      expect(await migrationRows(payload)).toBe(1);
    },
    120_000,
  );

  it.each(['disabled', 'enabled'] as const)(
    'recovers a down migration when Payload bookkeeping fails after the schema change with transactions %s',
    async (transactionMode) => {
      const { payload } = await createPayload(transactionMode);
      await runTargetUp(payload);
      const failure = failNextMigrationBookkeepingWrite(payload, 'delete');
      await expectRunnerFailure(() => payload.db.migrateDown());
      failure.restore();
      expect(failure.failed()).toBe(true);

      // The enabled runner transaction restores the schema; the disabled
      // runner has already committed the full rollback and only needs to
      // finish deleting the migration record on retry.
      await expectImageSizeColumns(payload, transactionMode === 'enabled');
      expect(await migrationRows(payload)).toBe(1);

      await payload.db.migrateDown();
      await expectImageSizeColumns(payload, false);
      await expectVariantIndexes(payload, false);
      expect(await migrationRows(payload)).toBe(0);
    },
    120_000,
  );

  it.each(['disabled', 'enabled'] as const)(
    'rolls back a forced up failure and retries safely with Payload transactions %s',
    async (transactionMode) => {
      const { payload } = await createPayload(transactionMode);
      await applyFailureAndRetryUp(payload);
    },
    120_000,
  );

  it.each(['disabled', 'enabled'] as const)(
    'rolls back a forced down failure, retries, and protects populated media with Payload transactions %s',
    async (transactionMode) => {
      const { mediaDirectory, payload } = await createPayload(transactionMode);
      await runTargetUp(payload);
      await applyFailureAndRetryDown(payload);
      await runTargetUp(payload);
      await expectPopulatedRollbackFailsClosed(payload, mediaDirectory);
    },
    120_000,
  );
});
