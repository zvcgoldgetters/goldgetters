import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-sqlite';

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.run(sql`CREATE TABLE \`import_runs\` (
  	\`id\` integer PRIMARY KEY NOT NULL,
  	\`run_id\` text NOT NULL,
  	\`manifest_id\` text NOT NULL,
  	\`environment\` text NOT NULL,
  	\`dry_run\` integer DEFAULT true NOT NULL,
  	\`status\` text NOT NULL,
  	\`started_at\` text NOT NULL,
  	\`finished_at\` text,
  	\`summary\` text,
  	\`updated_at\` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
  	\`created_at\` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL
  );
  `);
  await db.run(
    sql`CREATE UNIQUE INDEX \`import_runs_run_id_idx\` ON \`import_runs\` (\`run_id\`);`,
  );
  await db.run(
    sql`CREATE INDEX \`import_runs_updated_at_idx\` ON \`import_runs\` (\`updated_at\`);`,
  );
  await db.run(
    sql`CREATE INDEX \`import_runs_created_at_idx\` ON \`import_runs\` (\`created_at\`);`,
  );
}

export async function down({
  db,
  payload,
  req,
}: MigrateDownArgs): Promise<void> {
  const result = await db.run(
    sql`SELECT COUNT(*) AS count FROM \`import_runs\`;`,
  );
  if (Number(result.rows[0]?.count ?? 0) > 0) {
    throw new Error(
      'Cannot remove import run history; restore a verified backup instead.',
    );
  }
  await db.run(sql`DROP TABLE \`import_runs\`;`);
}
