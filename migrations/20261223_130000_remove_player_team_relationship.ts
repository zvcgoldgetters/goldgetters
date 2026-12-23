import {
  type MigrateDownArgs,
  type MigrateUpArgs,
  sql,
} from '@payloadcms/db-sqlite';

export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.run(sql`DROP TABLE IF EXISTS \`teams_rels\`;`);
  await db.run(sql`DROP INDEX IF EXISTS \`players_team_idx\`;`);

  const tableInfo = await db.run(sql`PRAGMA table_info('players')`);
  const hasTeamId = tableInfo.rows.some((row) => row.name === 'team_id');
  if (!hasTeamId) {
    return;
  }

  // SQLite rejects DROP COLUMN on a column referenced by a FOREIGN KEY.
  // Rebuild players without team_id and its FK constraint, preserving all rows.
  const indexRows = await db.run(
    sql`SELECT sql FROM sqlite_master WHERE type = 'index' AND tbl_name = 'players' AND sql IS NOT NULL`,
  );
  const indexStatements = indexRows.rows
    .map((row) => (typeof row.sql === 'string' ? row.sql : ''))
    .filter((statement) => statement.length > 0);

  const foreignKeyRows = await db.run(sql`PRAGMA foreign_key_list('players')`);
  const fkConstraints = foreignKeyRows.rows
    .filter((row) => row.from !== 'team_id')
    .map((row) => {
      const from = String(row.from);
      const table = String(row.table);
      const to = String(row.to);
      const onUpdate = String(row.on_update ?? 'NO ACTION');
      const onDelete = String(row.on_delete ?? 'NO ACTION');
      return `FOREIGN KEY (\`${from}\`) REFERENCES \`${table}\`(\`${to}\`) ON UPDATE ${onUpdate} ON DELETE ${onDelete}`;
    });

  const keptColumns = tableInfo.rows.filter((row) => row.name !== 'team_id');
  const columnDefs = keptColumns.map((row) => {
    const name = String(row.name);
    const type = String(row.type || 'text');
    const notNull = row.notnull === 1 ? ' NOT NULL' : '';
    const rawDefault =
      row.dflt_value !== null && row.dflt_value !== undefined
        ? String(row.dflt_value)
        : '';
    const dfltValue = rawDefault
      ? ` DEFAULT ${rawDefault.includes('(') && !rawDefault.startsWith('(') ? `(${rawDefault})` : rawDefault}`
      : '';
    const pk = row.pk === 1 ? ' PRIMARY KEY' : '';
    return `\`${name}\` ${type}${pk}${notNull}${dfltValue}`;
  });
  const columnNames = keptColumns
    .map((row) => `\`${String(row.name)}\``)
    .join(', ');

  await db.run(sql`PRAGMA foreign_keys = OFF;`);
  try {
    await db.run(
      sql.raw(
        `CREATE TABLE \`__new_players\` (${[...columnDefs, ...fkConstraints].join(', ')});`,
      ),
    );
    await db.run(
      sql.raw(
        `INSERT INTO \`__new_players\` (${columnNames}) SELECT ${columnNames} FROM \`players\`;`,
      ),
    );
    await db.run(sql`DROP TABLE \`players\`;`);
    await db.run(sql`ALTER TABLE \`__new_players\` RENAME TO \`players\`;`);
    for (const statement of indexStatements) {
      await db.run(sql.raw(statement));
    }
  } finally {
    await db.run(sql`PRAGMA foreign_keys = ON;`);
  }
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  // Lossy rollback: recreates empty team_id column, index, and teams_rels table.
  // Prior player-to-team links cannot be restored without a backup/PITR.
  await db.run(
    sql`ALTER TABLE \`players\` ADD \`team_id\` integer REFERENCES \`teams\`(\`id\`);`,
  );
  await db.run(
    sql`CREATE INDEX IF NOT EXISTS \`players_team_idx\` ON \`players\` (\`team_id\`);`,
  );
  await db.run(sql`CREATE TABLE IF NOT EXISTS \`teams_rels\` (
    \`id\` integer PRIMARY KEY NOT NULL,
    \`order\` integer,
    \`parent_id\` integer NOT NULL,
    \`path\` text NOT NULL,
    \`players_id\` integer,
    FOREIGN KEY (\`parent_id\`) REFERENCES \`teams\`(\`id\`) ON UPDATE no action ON DELETE cascade,
    FOREIGN KEY (\`players_id\`) REFERENCES \`players\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );`);
  await db.run(
    sql`CREATE INDEX IF NOT EXISTS \`teams_rels_order_idx\` ON \`teams_rels\` (\`order\`);`,
  );
  await db.run(
    sql`CREATE INDEX IF NOT EXISTS \`teams_rels_parent_idx\` ON \`teams_rels\` (\`parent_id\`);`,
  );
  await db.run(
    sql`CREATE INDEX IF NOT EXISTS \`teams_rels_path_idx\` ON \`teams_rels\` (\`path\`);`,
  );
  await db.run(
    sql`CREATE INDEX IF NOT EXISTS \`teams_rels_players_id_idx\` ON \`teams_rels\` (\`players_id\`);`,
  );
}
