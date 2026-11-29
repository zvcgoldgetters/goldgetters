import { MigrateDownArgs, MigrateUpArgs, sql } from '@payloadcms/db-sqlite';

// Never discard an existing schedule while bringing linked events into sync.
export async function up({ db }: MigrateUpArgs): Promise<void> {
  const result = await db.run(sql`
    SELECT COUNT(*) AS count
    FROM "team_events" AS e
    LEFT JOIN "matches" AS m ON m."id" = e."match_id"
    WHERE e."match_id" IS NOT NULL AND (
      m."id" IS NULL OR e."type" != 'match'
      OR e."title" IS NOT m."title"
      OR e."date" IS NOT m."date"
      OR e."venue_id" IS NOT m."venue_id"
      OR e."status" IS NOT CASE m."status"
        WHEN 'played' THEN 'completed'
        WHEN 'postponed' THEN 'rescheduled'
        WHEN 'cancelled' THEN 'cancelled'
        ELSE 'scheduled'
      END
    );
  `);
  if (Number(result.rows[0]?.count ?? 0) > 0) {
    throw new Error(
      'Match schedule audit stopped: linked event schedules require reconciliation.',
    );
  }
}

export async function down(_args: MigrateDownArgs): Promise<void> {}
