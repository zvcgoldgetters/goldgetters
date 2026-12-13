import { sql } from '@payloadcms/db-sqlite';
import type { MigrateDownArgs, MigrateUpArgs } from '@payloadcms/db-sqlite';

async function atomically(
  db: MigrateUpArgs['db'],
  req: MigrateUpArgs['req'],
  operation: (transactionDb: MigrateUpArgs['db']) => Promise<void>,
): Promise<void> {
  // Payload already supplies a transaction when SQLite transactions are
  // enabled. Its default adapter can return no transaction, so provide one
  // here for that supported configuration. Do not toggle foreign_keys: SQLite
  // ignores that pragma inside an active transaction. The rebuild keeps all
  // foreign-key enforcement active and preserves supported relation records.
  if (await req.transactionID) {
    await operation(db);
    return;
  }
  await db.transaction(async (transaction) =>
    operation(transaction as unknown as MigrateUpArgs['db']),
  );
}

async function rebuildBookings(
  db: MigrateUpArgs['db'],
  nullableDate: boolean,
  bookingObjects: string[],
): Promise<void> {
  const dateConstraint = nullableDate ? '' : ' NOT NULL';
  await db.run(
    sql.raw(
      'CREATE TABLE __new_bookings (\n' +
        'id integer PRIMARY KEY NOT NULL,\n' +
        'date text' +
        dateConstraint +
        ',\n' +
        'category text,\n' +
        'amount numeric,\n' +
        'status text,\n' +
        'season_id integer,\n' +
        'player_id integer,\n' +
        'match_id integer,\n' +
        'note text,\n' +
        "updated_at text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,\n" +
        "created_at text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,\n" +
        'FOREIGN KEY (season_id) REFERENCES seasons(id) ON UPDATE no action ON DELETE set null,\n' +
        'FOREIGN KEY (player_id) REFERENCES players(id) ON UPDATE no action ON DELETE set null,\n' +
        'FOREIGN KEY (match_id) REFERENCES matches(id) ON UPDATE no action ON DELETE set null\n' +
        ');',
    ),
  );
  await db.run(
    sql.raw(
      'INSERT INTO __new_bookings (id, date, category, amount, status, season_id, player_id, match_id, note, updated_at, created_at) ' +
        'SELECT id, date, category, amount, status, season_id, player_id, match_id, note, updated_at, created_at FROM bookings;',
    ),
  );
  await db.run(sql.raw('DROP TABLE bookings;'));
  await db.run(sql.raw('ALTER TABLE __new_bookings RENAME TO bookings;'));
  for (const statement of bookingObjects) {
    await db.run(sql.raw(statement));
  }
}

type CapturedSchemaObject = { sql: string };

type TableName = { name: string };

type ForeignKeyTarget = { table?: string };

function quoteIdentifier(identifier: string): string {
  return `"${identifier.replaceAll('"', '""')}"`;
}

function quoteLiteral(value: string): string {
  return `'${value.replaceAll("'", "''")}'`;
}

function normalizedSQL(statement: string): string {
  let normalized = '';
  let inString = false;
  for (let index = 0; index < statement.length; index += 1) {
    const character = statement[index] ?? '';
    if (character === "'") {
      normalized += character;
      if (inString && statement[index + 1] === "'") {
        normalized += "'";
        index += 1;
      } else {
        inString = !inString;
      }
    } else if (inString) {
      normalized += character;
    } else if (/\s/.test(character) || '`"[];'.includes(character)) {
      continue;
    } else {
      normalized += character.toLowerCase();
    }
  }
  return normalized;
}

function canonicalBookingsDDL(nullableDate: boolean): string {
  return (
    'CREATE TABLE bookings (' +
    'id integer PRIMARY KEY NOT NULL,' +
    `date text${nullableDate ? '' : ' NOT NULL'},` +
    'category text,' +
    'amount numeric,' +
    'status text,' +
    'season_id integer,' +
    'player_id integer,' +
    'match_id integer,' +
    'note text,' +
    "updated_at text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL," +
    "created_at text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL," +
    'FOREIGN KEY (season_id) REFERENCES seasons(id) ON UPDATE no action ON DELETE set null,' +
    'FOREIGN KEY (player_id) REFERENCES players(id) ON UPDATE no action ON DELETE set null,' +
    'FOREIGN KEY (match_id) REFERENCES matches(id) ON UPDATE no action ON DELETE set null' +
    ')'
  );
}

async function captureBookingSchemaObjects(
  db: MigrateUpArgs['db'],
  nullableDate: boolean,
): Promise<string[]> {
  const tables = await db.run(
    sql.raw(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name;",
    ),
  );
  const unsupportedIncomingReferences = new Set<string>();
  for (const row of tables.rows) {
    const tableName = (row as unknown as TableName).name;
    const quotedTable = quoteIdentifier(tableName);
    const references = await db.run(
      sql.raw(`PRAGMA foreign_key_list(${quotedTable});`),
    );
    for (const reference of references.rows) {
      const target = (
        reference as unknown as ForeignKeyTarget
      ).table?.toLowerCase();
      if (
        target === 'bookings' &&
        tableName.toLowerCase() !== 'payload_locked_documents_rels'
      ) {
        unsupportedIncomingReferences.add(tableName);
      }
      if (target === 'payload_locked_documents_rels') {
        unsupportedIncomingReferences.add(tableName);
      }
    }
  }

  if (unsupportedIncomingReferences.size > 0) {
    throw new Error(
      `Cannot rebuild bookings: unsupported incoming foreign key(s) from ${[...unsupportedIncomingReferences].join(', ')}`,
    );
  }

  const table = await db.run(
    sql.raw(
      "SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'bookings' COLLATE NOCASE;",
    ),
  );
  const definition = (
    table.rows[0] as unknown as CapturedSchemaObject | undefined
  )?.sql;
  if (
    !definition ||
    normalizedSQL(definition) !==
      normalizedSQL(canonicalBookingsDDL(nullableDate))
  ) {
    throw new Error(
      'Cannot rebuild bookings: unsupported columns or table constraints',
    );
  }

  const objects = await db.run(
    sql.raw(
      "SELECT name, sql FROM sqlite_master WHERE tbl_name = 'bookings' COLLATE NOCASE AND type IN ('index', 'trigger') ORDER BY type, name;",
    ),
  );
  const schemaObjects: string[] = [];
  for (const row of objects.rows) {
    const object = row as unknown as { name: string; sql: string | null };
    if (!object.sql) {
      throw new Error(
        `Cannot rebuild bookings: unsupported implicit index ${object.name}`,
      );
    }
    schemaObjects.push(object.sql);
  }
  return schemaObjects;
}

async function preserveLockedBookingReferences(
  db: MigrateUpArgs['db'],
  bookingObjects: string[],
  nullableDate: boolean,
): Promise<void> {
  const table = await db.run(
    sql.raw(
      "SELECT name, sql FROM sqlite_master WHERE type = 'table' AND name = 'payload_locked_documents_rels' COLLATE NOCASE;",
    ),
  );
  const lockTable = table.rows[0] as unknown as
    (CapturedSchemaObject & TableName) | undefined;
  const createTable = lockTable?.sql;
  const relationTable = lockTable?.name;
  if (!createTable || !relationTable) {
    await rebuildBookings(db, nullableDate, bookingObjects);
    return;
  }
  const quotedRelationTable = quoteIdentifier(relationTable);

  const foreignKeys = await db.run(
    sql.raw(`PRAGMA foreign_key_list(${quotedRelationTable});`),
  );
  const hasBookingReference = foreignKeys.rows.some(
    (row) =>
      (row as unknown as ForeignKeyTarget).table?.toLowerCase() === 'bookings',
  );
  if (!hasBookingReference) {
    await rebuildBookings(db, nullableDate, bookingObjects);
    return;
  }

  const dependentObjects = await db.run(
    sql.raw(
      `SELECT sql FROM sqlite_master WHERE tbl_name = ${quoteLiteral(relationTable)} COLLATE NOCASE AND type IN ('index', 'trigger') AND sql IS NOT NULL ORDER BY type, name;`,
    ),
  );
  const schemaObjects = dependentObjects.rows.map(
    (row) => (row as unknown as CapturedSchemaObject).sql,
  );
  const columns = await db.run(
    sql.raw(`PRAGMA table_info(${quotedRelationTable});`),
  );
  const columnNames = columns.rows.map(
    (row) => (row as unknown as { name: string }).name,
  );
  if (columnNames.length === 0) {
    throw new Error(
      'Cannot preserve booking lock references: no relation columns',
    );
  }
  const quotedColumns = columnNames.map(quoteIdentifier).join(', ');
  const snapshotTable = '__booking_lock_relations_snapshot';
  const snapshotExists = await db.run(
    sql.raw(
      `SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = '${snapshotTable}' COLLATE NOCASE;`,
    ),
  );
  if (snapshotExists.rows.length > 0) {
    throw new Error(
      `Cannot preserve booking lock references: ${snapshotTable} already exists`,
    );
  }

  // The relation table itself points at bookings, so preserve its data in a
  // transaction-local snapshot while rebuilding the parent table. Recreate
  // the exact original table definition and its explicit indexes/triggers.
  await db.run(
    sql.raw(
      `CREATE TABLE ${snapshotTable} AS SELECT ${quotedColumns} FROM ${quotedRelationTable};`,
    ),
  );
  await db.run(sql.raw(`DROP TABLE ${quotedRelationTable};`));
  await rebuildBookings(db, nullableDate, bookingObjects);
  await db.run(sql.raw(createTable));
  await db.run(
    sql.raw(
      `INSERT INTO ${quotedRelationTable} (${quotedColumns}) SELECT ${quotedColumns} FROM ${snapshotTable};`,
    ),
  );
  for (const statement of schemaObjects) {
    await db.run(sql.raw(statement));
  }
  await db.run(sql.raw(`DROP TABLE ${snapshotTable};`));
}

export async function up({ db, req }: MigrateUpArgs): Promise<void> {
  await atomically(db, req, async (transactionDb) => {
    const bookingObjects = await captureBookingSchemaObjects(
      transactionDb,
      false,
    );
    await preserveLockedBookingReferences(transactionDb, bookingObjects, true);
  });
}

export async function down({ db, req }: MigrateDownArgs): Promise<void> {
  await atomically(db, req, async (transactionDb) => {
    const { rows } = await transactionDb.run(
      sql.raw('SELECT COUNT(*) AS count FROM bookings WHERE date IS NULL;'),
    );
    if (
      Number(
        (rows[0] as unknown as { count: number } | undefined)?.count ?? 0,
      ) > 0
    ) {
      throw new Error(
        'Cannot make booking dates required while undated open payments exist',
      );
    }
    const bookingObjects = await captureBookingSchemaObjects(
      transactionDb,
      true,
    );
    await preserveLockedBookingReferences(transactionDb, bookingObjects, false);
  });
}
