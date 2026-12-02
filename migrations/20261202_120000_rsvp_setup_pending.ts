import {
  type MigrateDownArgs,
  type MigrateUpArgs,
  sql,
} from '@payloadcms/db-sqlite';

export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.run(
    sql`ALTER TABLE matches ADD COLUMN rsvp_setup_pending integer DEFAULT 1;`,
  );
  // Already-open events have an established invitation list; other matches remain pending.
  await db.run(
    sql`UPDATE matches SET rsvp_setup_pending = 0 WHERE EXISTS (SELECT 1 FROM rsvp_events WHERE rsvp_events.match_id = matches.id AND rsvp_events.invitation_sent_at IS NOT NULL);`,
  );
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.run(sql`ALTER TABLE matches DROP COLUMN rsvp_setup_pending;`);
}
