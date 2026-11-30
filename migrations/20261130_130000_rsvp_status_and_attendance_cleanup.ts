import { MigrateDownArgs, MigrateUpArgs, sql } from '@payloadcms/db-sqlite';

async function getRsvpResponseColumnNames(
  db: MigrateUpArgs['db'],
): Promise<Set<string>> {
  const result = await db.run(sql.raw(`PRAGMA table_info('rsvp_responses');`));
  return new Set(
    result.rows.map((row) => String((row as { name?: unknown }).name ?? '')),
  );
}

export async function up({ db }: MigrateUpArgs): Promise<void> {
  const rsvpEventColumnsResult = await db.run(
    sql.raw(`PRAGMA table_info('rsvp_events');`),
  );
  const rsvpEventColumns = new Set(
    rsvpEventColumnsResult.rows.map((row) =>
      String((row as { name?: unknown }).name ?? ''),
    ),
  );

  // The removed 'review' value was never a real state: map every legacy
  // review row to draft. Access is driven by the timestamp, which remains
  // untouched, so a previously reviewed and sent event stays accessible.
  if (rsvpEventColumns.has('invitation_status')) {
    await db.run(sql`
      UPDATE \`rsvp_events\`
      SET \`invitation_status\` = 'draft'
      WHERE \`invitation_status\` = 'review';
    `);
  }

  const responseColumns = await getRsvpResponseColumnNames(db);
  if (!responseColumns.has('actual_attendance')) return;

  // Never discard attendance data that could not come from Drupal.
  const valueRows = await db.run(sql`
    SELECT COUNT(*) AS count
    FROM \`rsvp_responses\`
    WHERE \`actual_attendance\` IS NOT NULL;
  `);
  if (Number(valueRows.rows[0]?.count ?? 0) > 0) {
    throw new Error(
      'RSVP cleanup migration stopped: actual_attendance values require reconciliation.',
    );
  }

  await db.run(
    sql`ALTER TABLE \`rsvp_responses\` DROP COLUMN \`actual_attendance\`;`,
  );
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  const responseColumns = await getRsvpResponseColumnNames(db);
  if (!responseColumns.has('actual_attendance')) {
    await db.run(
      sql`ALTER TABLE \`rsvp_responses\` ADD \`actual_attendance\` text;`,
    );
  }
}
