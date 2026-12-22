import { MigrateDownArgs, MigrateUpArgs, sql } from '@payloadcms/db-sqlite';

export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.run(sql`CREATE TABLE IF NOT EXISTS \`teams_rels\` (
    \`id\` integer PRIMARY KEY NOT NULL,
    \`order\` integer,
    \`parent_id\` integer NOT NULL,
    \`path\` text NOT NULL,
    \`players_id\` integer,
    FOREIGN KEY (\`parent_id\`) REFERENCES \`teams\`(\`id\`) ON UPDATE no action ON DELETE cascade,
    FOREIGN KEY (\`players_id\`) REFERENCES \`players\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );
  `);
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

// Compatibility repair for databases migrated before the team/player relation
// table was included in the core schema snapshot. Never remove relation data
// when a deployment rolls migrations back.
export async function down(_args: MigrateDownArgs): Promise<void> {}
