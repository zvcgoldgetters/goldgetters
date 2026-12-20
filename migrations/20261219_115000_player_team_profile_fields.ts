import {
  type MigrateDownArgs,
  type MigrateUpArgs,
  sql,
} from '@payloadcms/db-sqlite';

type ColumnSpec = {
  readonly name: string;
  readonly definition: string;
};

type IndexSpec = {
  readonly name: string;
  readonly table: string;
  readonly column: string;
};

const playerColumns: readonly ColumnSpec[] = [
  {
    name: 'photo_id',
    definition: 'integer REFERENCES `media`(`id`) ON DELETE set null',
  },
  { name: 'position', definition: 'text' },
  { name: 'club_role', definition: 'text' },
  { name: 'license_status', definition: 'text' },
  { name: 'joined_at', definition: 'text' },
  { name: 'birth_date', definition: 'text' },
];

const teamColumns: readonly ColumnSpec[] = [
  {
    name: 'image_id',
    definition: 'integer REFERENCES `media`(`id`) ON DELETE set null',
  },
  {
    name: 'logo_id',
    definition: 'integer REFERENCES `media`(`id`) ON DELETE set null',
  },
  {
    name: 'kit_image_id',
    definition: 'integer REFERENCES `media`(`id`) ON DELETE set null',
  },
];

const profileIndexes: readonly IndexSpec[] = [
  { name: 'players_photo_idx', table: 'players', column: 'photo_id' },
  { name: 'teams_image_idx', table: 'teams', column: 'image_id' },
  { name: 'teams_logo_idx', table: 'teams', column: 'logo_id' },
  { name: 'teams_kit_image_idx', table: 'teams', column: 'kit_image_id' },
];

async function atomically(
  db: MigrateUpArgs['db'],
  req: MigrateUpArgs['req'],
  operation: (transactionDb: MigrateUpArgs['db']) => Promise<void>,
): Promise<void> {
  // Payload disables SQLite transactions by default in payload.config.ts.
  // Wrap the schema changes in a transaction when one is not already active
  // so partial failures roll back cleanly, and pair with idempotent guards
  // below so retries after bookkeeping failures also succeed safely.
  if (await req.transactionID) {
    await operation(db);
    return;
  }
  await db.transaction(async (transaction) =>
    operation(transaction as unknown as MigrateUpArgs['db']),
  );
}

async function getTableColumns(
  db: MigrateUpArgs['db'],
  table: string,
): Promise<Set<string>> {
  const result = await db.run(sql.raw(`PRAGMA table_info(\`${table}\`);`));
  return new Set(
    result.rows.map((row) => String((row as unknown as { name: string }).name)),
  );
}

async function ensureColumns(
  db: MigrateUpArgs['db'],
  table: string,
  specs: readonly ColumnSpec[],
): Promise<void> {
  const existing = await getTableColumns(db, table);
  for (const spec of specs) {
    if (!existing.has(spec.name)) {
      await db.run(
        sql.raw(
          `ALTER TABLE \`${table}\` ADD \`${spec.name}\` ${spec.definition};`,
        ),
      );
    }
  }
}

async function assertNoPopulatedProfileData(
  db: MigrateUpArgs['db'],
  table: string,
  specs: readonly ColumnSpec[],
): Promise<void> {
  const existing = await getTableColumns(db, table);
  const present = specs
    .map((spec) => spec.name)
    .filter((column) => existing.has(column));
  if (present.length === 0) {
    return;
  }
  const predicate = present
    .map((column) => `\`${column}\` IS NOT NULL`)
    .join(' OR ');
  const { rows } = await db.run(
    sql.raw(`SELECT COUNT(*) AS count FROM \`${table}\` WHERE ${predicate};`),
  );
  const count = Number(
    (rows[0] as unknown as { count: number } | undefined)?.count ?? 0,
  );
  if (count > 0) {
    throw new Error(
      `Automatic rollback aborted: ${table} has ${count} row(s) with populated profile fields. Back up and export/clear those fields or restore a verified backup before rolling back.`,
    );
  }
}

async function dropColumns(
  db: MigrateUpArgs['db'],
  table: string,
  specs: readonly ColumnSpec[],
): Promise<void> {
  const existing = await getTableColumns(db, table);
  for (const spec of [...specs].reverse()) {
    if (existing.has(spec.name)) {
      await db.run(
        sql.raw(`ALTER TABLE \`${table}\` DROP COLUMN \`${spec.name}\`;`),
      );
    }
  }
}

/**
 * Adds nullable player and team profile columns and indexes.
 *
 * Recovery note: `up` is atomic when a transaction is supported and idempotent
 * on retry (checks `PRAGMA table_info` before adding columns and uses
 * `CREATE INDEX IF NOT EXISTS`).
 *
 * Rollback note: `down` is data-preserving by default — it refuses to drop
 * columns if any row contains non-null profile data. To roll back a populated
 * database, take a verified backup (or restore the pre-migration snapshot) or
 * explicitly archive and clear the profile columns before re-running `down`.
 */
export async function up({ db, req }: MigrateUpArgs): Promise<void> {
  await atomically(db, req, async (transactionDb) => {
    await ensureColumns(transactionDb, 'players', playerColumns);
    await ensureColumns(transactionDb, 'teams', teamColumns);
    for (const index of profileIndexes) {
      await transactionDb.run(
        sql.raw(
          `CREATE INDEX IF NOT EXISTS \`${index.name}\` ON \`${index.table}\` (\`${index.column}\`);`,
        ),
      );
    }
  });
}

export async function down({ db, req }: MigrateDownArgs): Promise<void> {
  await atomically(db, req, async (transactionDb) => {
    await assertNoPopulatedProfileData(transactionDb, 'teams', teamColumns);
    await assertNoPopulatedProfileData(transactionDb, 'players', playerColumns);
    for (const index of [...profileIndexes].reverse()) {
      await transactionDb.run(
        sql.raw(`DROP INDEX IF EXISTS \`${index.name}\`;`),
      );
    }
    await dropColumns(transactionDb, 'teams', teamColumns);
    await dropColumns(transactionDb, 'players', playerColumns);
  });
}
