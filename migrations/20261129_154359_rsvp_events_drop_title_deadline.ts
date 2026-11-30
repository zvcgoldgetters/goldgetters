import { MigrateDownArgs, MigrateUpArgs, sql } from '@payloadcms/db-sqlite';

async function getRsvpEventColumnNames(
  db: MigrateUpArgs['db'],
): Promise<Set<string>> {
  const result = await db.run(sql.raw(`PRAGMA table_info('rsvp_events');`));
  return new Set(
    result.rows.map((row) => String((row as { name?: unknown }).name ?? '')),
  );
}

export async function up({ db }: MigrateUpArgs): Promise<void> {
  const columns = await getRsvpEventColumnNames(db);
  for (const column of ['title', 'response_deadline'] as const) {
    if (!columns.has(column)) continue;
    const result = await db.run(
      sql.raw(
        `SELECT COUNT(*) AS count FROM \`rsvp_events\` WHERE \`${column}\` IS NOT NULL;`,
      ),
    );
    if (Number(result.rows[0]?.count ?? 0) > 0) {
      throw new Error(
        `RSVP migration stopped: existing ${column} values require reconciliation.`,
      );
    }
  }
  if (columns.has('title')) {
    await db.run(sql`ALTER TABLE \`rsvp_events\` DROP COLUMN \`title\`;`);
  }
  if (columns.has('response_deadline')) {
    await db.run(
      sql`ALTER TABLE \`rsvp_events\` DROP COLUMN \`response_deadline\`;`,
    );
  }
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  const columns = await getRsvpEventColumnNames(db);
  if (!columns.has('title')) {
    await db.run(sql`ALTER TABLE \`rsvp_events\` ADD \`title\` text;`);
  }
  if (!columns.has('response_deadline')) {
    await db.run(
      sql`ALTER TABLE \`rsvp_events\` ADD \`response_deadline\` text;`,
    );
  }
}
