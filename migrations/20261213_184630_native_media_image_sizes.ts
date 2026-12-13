import { sql } from '@payloadcms/db-sqlite';
import type { MigrateDownArgs, MigrateUpArgs } from '@payloadcms/db-sqlite';

const derivativeWidths = [480, 960, 1600] as const;
const derivativeFields = [
  'url',
  'width',
  'height',
  'mime_type',
  'filesize',
  'filename',
] as const;
const expectedColumnTypes = new Map(
  derivativeWidths.flatMap((width) =>
    derivativeFields.map(
      (field) =>
        [
          `sizes_w${width}_${field}`,
          field === 'url' || field === 'mime_type' || field === 'filename'
            ? 'text'
            : 'numeric',
        ] as const,
    ),
  ),
);

type MigrationDatabase = MigrateUpArgs['db'];

type MediaColumn = {
  dflt_value: string | null;
  hidden: number;
  name: string;
  notnull: number;
  pk: number;
  type: string;
};

type MediaIndex = {
  name: string;
  origin: string;
  partial: number;
  unique: number;
};

function normalizedSql(sqlText: string): string {
  return sqlText
    .replaceAll('"', '')
    .replaceAll('`', '')
    .replaceAll('[', '')
    .replaceAll(']', '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

function splitTableDefinitions(createTableSql: string): string[] {
  const definitions: string[] = [];
  let depth = 0;
  let definitionStart = -1;
  let quote: string | null = null;
  let bodyStarted = false;

  for (let index = 0; index < createTableSql.length; index += 1) {
    const character = createTableSql[index];
    const nextCharacter = createTableSql[index + 1];
    if (character === undefined) {
      continue;
    }
    if (quote !== null) {
      if (character === quote) {
        if (nextCharacter === quote) {
          index += 1;
        } else {
          quote = null;
        }
      } else if (quote === ']' && character === ']') {
        quote = null;
      }
      continue;
    }
    if (character === '-' && nextCharacter === '-') {
      throw new Error(
        'Cannot safely inspect native media image size migration: comments in the media table definition are unsupported',
      );
    }
    if (character === '/' && nextCharacter === '*') {
      throw new Error(
        'Cannot safely inspect native media image size migration: comments in the media table definition are unsupported',
      );
    }
    if (character === '"' || character === "'" || character === '`') {
      quote = character;
      continue;
    }
    if (character === '[') {
      quote = ']';
      continue;
    }
    if (character === '(') {
      if (depth === 0) {
        bodyStarted = true;
        definitionStart = index + 1;
      }
      depth += 1;
      continue;
    }
    if (character === ')') {
      depth -= 1;
      if (depth < 0) {
        break;
      }
      if (depth === 0) {
        definitions.push(createTableSql.slice(definitionStart, index).trim());
        return definitions;
      }
      continue;
    }
    if (character === ',' && depth === 1) {
      definitions.push(createTableSql.slice(definitionStart, index).trim());
      definitionStart = index + 1;
    }
  }

  if (!bodyStarted || quote !== null || depth !== 0) {
    throw new Error(
      'Cannot safely inspect native media image size migration: media table definition could not be parsed',
    );
  }
  throw new Error(
    'Cannot safely inspect native media image size migration: media table definition is incomplete',
  );
}

function definitionIdentifier(definition: string): string | undefined {
  const match =
    /^\s*(?:"((?:[^"]|"")+)"|`([^`]+)`|\[([^\]]+)\]|([a-z_][a-z0-9_]*))/i.exec(
      definition,
    );
  return (match?.[1] ?? match?.[2] ?? match?.[3] ?? match?.[4])
    ?.replaceAll('""', '"')
    .toLowerCase();
}

function referencesIdentifier(sqlText: string, identifier: string): boolean {
  const unquoted = sqlText
    .replaceAll('"', '')
    .replaceAll('`', '')
    .replaceAll('[', '')
    .replaceAll(']', '');
  return new RegExp(`(^|[^a-z0-9_])${identifier}([^a-z0-9_]|$)`, 'i').test(
    unquoted,
  );
}

function isDerivativeColumnName(name: string): boolean {
  return /^sizes_w\d+_/i.test(name);
}

function isTableConstraint(definition: string): boolean {
  return /^\s*(?:constraint\b|primary\s+key\b|unique\s*\(|check\s*\(|foreign\s+key\b)/i.test(
    definition,
  );
}

async function imageSizeSchemaState(
  db: MigrationDatabase,
): Promise<'absent' | 'applied'> {
  const table = (await db.run(
    sql.raw('PRAGMA table_xinfo("media")'),
  )) as unknown as { rows: MediaColumn[] };
  const columns = new Map(
    table.rows.map((column) => [column.name.toLowerCase(), column]),
  );
  if (!columns.has('id') || !columns.has('filename')) {
    throw new Error(
      'Cannot determine native media image size migration state: the media table is missing required base columns',
    );
  }

  const tableDefinition = (await db.run(
    sql.raw(
      "SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'media'",
    ),
  )) as unknown as { rows: { sql: string | null }[] };
  const createTableSql = tableDefinition.rows[0]?.sql;
  if (typeof createTableSql !== 'string') {
    throw new Error(
      'Cannot determine native media image size migration state: media table definition is missing',
    );
  }
  const columnDefinitions = new Map<string, string>();
  for (const definition of splitTableDefinitions(createTableSql)) {
    if (isTableConstraint(definition)) {
      if (
        [...expectedColumnTypes.keys()].some((name) =>
          referencesIdentifier(definition, name),
        )
      ) {
        throw new Error(
          'Cannot safely recover native media image size migration: a table constraint references a derivative column',
        );
      }
      continue;
    }
    const name = definitionIdentifier(definition);
    if (!name || !columns.has(name) || columnDefinitions.has(name)) {
      throw new Error(
        'Cannot safely inspect native media image size migration: media column definitions do not match SQLite metadata',
      );
    }
    columnDefinitions.set(name, definition);
  }
  if (columnDefinitions.size !== columns.size) {
    throw new Error(
      'Cannot safely inspect native media image size migration: media column definitions do not match SQLite metadata',
    );
  }

  const indexes = (await db.run(
    sql.raw('PRAGMA index_list("media")'),
  )) as unknown as { rows: MediaIndex[] };
  const indexDefinitions = (await db.run(
    sql.raw(
      "SELECT name, sql FROM sqlite_master WHERE type = 'index' AND tbl_name = 'media'",
    ),
  )) as unknown as { rows: { name: string; sql: string | null }[] };
  const expectedIndexes = derivativeWidths.map(
    (width) => `media_sizes_w${width}_sizes_w${width}_filename_idx`,
  );
  const expectedIndexDefinitions = new Map(
    indexDefinitions.rows.map(({ name, sql: definition }) => [
      name,
      definition,
    ]),
  );
  const expectedColumnNames = new Set<string>(expectedColumnTypes.keys());
  const unexpectedDerivativeColumns = [...columns.keys()].filter(
    (name) => isDerivativeColumnName(name) && !expectedColumnNames.has(name),
  );
  const appliedColumns = [...expectedColumnTypes.keys()].filter((name) =>
    columns.has(name),
  );
  const indexColumns = new Map<string, (string | null)[]>();
  for (const index of indexes.rows) {
    const safeIndexName = index.name.replaceAll('"', '""');
    const info = (await db.run(
      sql.raw(`PRAGMA index_info("${safeIndexName}")`),
    )) as unknown as { rows: { name: string | null }[] };
    indexColumns.set(
      index.name,
      info.rows.map(({ name }) => name?.toLowerCase() ?? null),
    );
  }

  for (const index of indexes.rows) {
    const indexColumnNames = indexColumns.get(index.name) ?? [];
    const indexSql = expectedIndexDefinitions.get(index.name);
    const referencesDerivative =
      indexColumnNames.some(
        (name) => name !== null && isDerivativeColumnName(name),
      ) ||
      (typeof indexSql === 'string' &&
        [...expectedColumnNames].some((name) =>
          referencesIdentifier(indexSql, name),
        ));
    if (!expectedIndexes.includes(index.name) && referencesDerivative) {
      throw new Error(
        'Cannot safely recover native media image size migration: an unexpected index references a derivative column',
      );
    }
  }

  const columnsAreComplete =
    appliedColumns.length === expectedColumnTypes.size &&
    unexpectedDerivativeColumns.length === 0 &&
    [...expectedColumnTypes].every(([name, type]) => {
      const column = columns.get(name);
      const definition = columnDefinitions.get(name);
      return (
        column?.type.trim().toLowerCase() === type &&
        column.notnull === 0 &&
        column.dflt_value === null &&
        column.pk === 0 &&
        column.hidden === 0 &&
        definition !== undefined &&
        normalizedSql(definition) === `${name} ${type}`
      );
    });
  const indexesAreComplete = expectedIndexes.every((name, index) => {
    const width = derivativeWidths[index];
    const indexRow = indexes.rows.find((row) => row.name === name);
    const definition = expectedIndexDefinitions.get(name);
    const indexedColumns = indexColumns.get(name);
    return (
      width !== undefined &&
      indexRow?.unique === 0 &&
      indexRow.origin === 'c' &&
      indexRow.partial === 0 &&
      typeof definition === 'string' &&
      normalizedSql(definition) ===
        `create index ${name} on media (sizes_w${width}_filename)` &&
      indexedColumns?.length === 1 &&
      indexedColumns[0] === `sizes_w${width}_filename`
    );
  });

  if (columnsAreComplete && indexesAreComplete) {
    return 'applied';
  }

  if (
    appliedColumns.length === 0 &&
    !indexes.rows.some((row) => expectedIndexes.includes(row.name)) &&
    unexpectedDerivativeColumns.length === 0
  ) {
    return 'absent';
  }

  throw new Error(
    'Cannot safely recover native media image size migration: schema is partially applied or does not match the expected columns and indexes',
  );
}

async function atomically(
  db: MigrateUpArgs['db'],
  req: MigrateUpArgs['req'],
  operation: (transactionDb: MigrateUpArgs['db']) => Promise<void>,
): Promise<void> {
  // Payload passes a transaction-bound db when adapter transactions are on.
  // Drizzle transactions remain available when Payload transactions are off.
  if (await req.transactionID) {
    await operation(db);
    return;
  }
  await db.transaction(async (transaction) =>
    operation(transaction as unknown as MigrateUpArgs['db']),
  );
}

export async function up({ db, req }: MigrateUpArgs): Promise<void> {
  await atomically(db, req, async (transactionDb) => {
    if ((await imageSizeSchemaState(transactionDb)) === 'applied') {
      // Payload may have committed the schema before its migration record write failed.
      return;
    }
    await transactionDb.run(
      sql.raw('ALTER TABLE "media" ADD "sizes_w480_url" text;'),
    );
    await transactionDb.run(
      sql.raw('ALTER TABLE "media" ADD "sizes_w480_width" numeric;'),
    );
    await transactionDb.run(
      sql.raw('ALTER TABLE "media" ADD "sizes_w480_height" numeric;'),
    );
    await transactionDb.run(
      sql.raw('ALTER TABLE "media" ADD "sizes_w480_mime_type" text;'),
    );
    await transactionDb.run(
      sql.raw('ALTER TABLE "media" ADD "sizes_w480_filesize" numeric;'),
    );
    await transactionDb.run(
      sql.raw('ALTER TABLE "media" ADD "sizes_w480_filename" text;'),
    );
    await transactionDb.run(
      sql.raw('ALTER TABLE "media" ADD "sizes_w960_url" text;'),
    );
    await transactionDb.run(
      sql.raw('ALTER TABLE "media" ADD "sizes_w960_width" numeric;'),
    );
    await transactionDb.run(
      sql.raw('ALTER TABLE "media" ADD "sizes_w960_height" numeric;'),
    );
    await transactionDb.run(
      sql.raw('ALTER TABLE "media" ADD "sizes_w960_mime_type" text;'),
    );
    await transactionDb.run(
      sql.raw('ALTER TABLE "media" ADD "sizes_w960_filesize" numeric;'),
    );
    await transactionDb.run(
      sql.raw('ALTER TABLE "media" ADD "sizes_w960_filename" text;'),
    );
    await transactionDb.run(
      sql.raw('ALTER TABLE "media" ADD "sizes_w1600_url" text;'),
    );
    await transactionDb.run(
      sql.raw('ALTER TABLE "media" ADD "sizes_w1600_width" numeric;'),
    );
    await transactionDb.run(
      sql.raw('ALTER TABLE "media" ADD "sizes_w1600_height" numeric;'),
    );
    await transactionDb.run(
      sql.raw('ALTER TABLE "media" ADD "sizes_w1600_mime_type" text;'),
    );
    await transactionDb.run(
      sql.raw('ALTER TABLE "media" ADD "sizes_w1600_filesize" numeric;'),
    );
    await transactionDb.run(
      sql.raw('ALTER TABLE "media" ADD "sizes_w1600_filename" text;'),
    );
    await transactionDb.run(
      sql.raw(
        'CREATE INDEX "media_sizes_w480_sizes_w480_filename_idx" ON "media" ("sizes_w480_filename");',
      ),
    );
    await transactionDb.run(
      sql.raw(
        'CREATE INDEX "media_sizes_w960_sizes_w960_filename_idx" ON "media" ("sizes_w960_filename");',
      ),
    );
    await transactionDb.run(
      sql.raw(
        'CREATE INDEX "media_sizes_w1600_sizes_w1600_filename_idx" ON "media" ("sizes_w1600_filename");',
      ),
    );
  });
}

export async function down({ db, req }: MigrateDownArgs): Promise<void> {
  await atomically(db, req, async (transactionDb) => {
    if ((await imageSizeSchemaState(transactionDb)) === 'absent') {
      // Payload may have committed the rollback before deleting its migration record failed.
      return;
    }

    const populated = await transactionDb.run(
      sql.raw(
        'SELECT COUNT(*) AS count FROM "media" WHERE ' +
          [480, 960, 1600]
            .flatMap((width) =>
              [
                'url',
                'width',
                'height',
                'mime_type',
                'filesize',
                'filename',
              ].map((field) => `"sizes_w${width}_${field}" IS NOT NULL`),
            )
            .join(' OR '),
      ),
    );
    const populatedRows = Number(
      (populated.rows[0] as unknown as { count?: number } | undefined)?.count ??
        0,
    );
    if (populatedRows > 0) {
      throw new Error(
        'Cannot remove native media image size fields while derivative metadata is populated; preserve or safely remove derivative references before retrying rollback',
      );
    }

    await transactionDb.run(
      sql.raw('DROP INDEX "media_sizes_w480_sizes_w480_filename_idx";'),
    );
    await transactionDb.run(
      sql.raw('DROP INDEX "media_sizes_w960_sizes_w960_filename_idx";'),
    );
    await transactionDb.run(
      sql.raw('DROP INDEX "media_sizes_w1600_sizes_w1600_filename_idx";'),
    );
    await transactionDb.run(
      sql.raw('ALTER TABLE "media" DROP COLUMN "sizes_w480_url";'),
    );
    await transactionDb.run(
      sql.raw('ALTER TABLE "media" DROP COLUMN "sizes_w480_width";'),
    );
    await transactionDb.run(
      sql.raw('ALTER TABLE "media" DROP COLUMN "sizes_w480_height";'),
    );
    await transactionDb.run(
      sql.raw('ALTER TABLE "media" DROP COLUMN "sizes_w480_mime_type";'),
    );
    await transactionDb.run(
      sql.raw('ALTER TABLE "media" DROP COLUMN "sizes_w480_filesize";'),
    );
    await transactionDb.run(
      sql.raw('ALTER TABLE "media" DROP COLUMN "sizes_w480_filename";'),
    );
    await transactionDb.run(
      sql.raw('ALTER TABLE "media" DROP COLUMN "sizes_w960_url";'),
    );
    await transactionDb.run(
      sql.raw('ALTER TABLE "media" DROP COLUMN "sizes_w960_width";'),
    );
    await transactionDb.run(
      sql.raw('ALTER TABLE "media" DROP COLUMN "sizes_w960_height";'),
    );
    await transactionDb.run(
      sql.raw('ALTER TABLE "media" DROP COLUMN "sizes_w960_mime_type";'),
    );
    await transactionDb.run(
      sql.raw('ALTER TABLE "media" DROP COLUMN "sizes_w960_filesize";'),
    );
    await transactionDb.run(
      sql.raw('ALTER TABLE "media" DROP COLUMN "sizes_w960_filename";'),
    );
    await transactionDb.run(
      sql.raw('ALTER TABLE "media" DROP COLUMN "sizes_w1600_url";'),
    );
    await transactionDb.run(
      sql.raw('ALTER TABLE "media" DROP COLUMN "sizes_w1600_width";'),
    );
    await transactionDb.run(
      sql.raw('ALTER TABLE "media" DROP COLUMN "sizes_w1600_height";'),
    );
    await transactionDb.run(
      sql.raw('ALTER TABLE "media" DROP COLUMN "sizes_w1600_mime_type";'),
    );
    await transactionDb.run(
      sql.raw('ALTER TABLE "media" DROP COLUMN "sizes_w1600_filesize";'),
    );
    await transactionDb.run(
      sql.raw('ALTER TABLE "media" DROP COLUMN "sizes_w1600_filename";'),
    );
  });
}
