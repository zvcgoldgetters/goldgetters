import {
  type MigrateUpArgs,
  type MigrateDownArgs,
  sql,
} from '@payloadcms/db-sqlite';

export async function up({ db }: MigrateUpArgs): Promise<void> {
  // Preserve legacy schedules and identities until all links can be reconciled.
  for (const table of [
    'team_events',
    'rsvp_events',
    'rsvp_events_rels',
    'rsvp_responses',
  ]) {
    const result = await db.run(
      sql.raw(`SELECT COUNT(*) AS count FROM "${table}";`),
    );
    if (Number(result.rows[0]?.count ?? 0) > 0) {
      throw new Error(
        `Direct RSVP migration stopped: ${table} contains records requiring reconciliation.`,
      );
    }
  }
  await db.run(sql`DROP INDEX IF EXISTS "rsvp_events_team_event_idx";`);
  await db.run(
    sql`ALTER TABLE "rsvp_events" RENAME COLUMN "team_event_id" TO "match_id";`,
  );
  // SQLite cannot change the renamed foreign key. Rebuild the empty parent table.
  await db.run(sql`CREATE TABLE "rsvp_events_new" (
    "id" integer PRIMARY KEY NOT NULL,
    "match_id" integer NOT NULL REFERENCES "matches"("id") ON DELETE SET NULL,
    "allow_maybe" integer DEFAULT true,
    "guest_list_visibility" text DEFAULT 'invitees' NOT NULL,
    "invitation_status" text DEFAULT 'draft' NOT NULL,
    "invitation_sent_at" text,
    "updated_at" text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
    "created_at" text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL
  );`);
  await db.run(sql`DROP TABLE "rsvp_events";`);
  await db.run(sql`ALTER TABLE "rsvp_events_new" RENAME TO "rsvp_events";`);
  await db.run(
    sql`CREATE UNIQUE INDEX "rsvp_events_match_idx" ON "rsvp_events" ("match_id");`,
  );
  await db.run(
    sql`CREATE INDEX "rsvp_events_updated_at_idx" ON "rsvp_events" ("updated_at");`,
  );
  await db.run(
    sql`CREATE INDEX "rsvp_events_created_at_idx" ON "rsvp_events" ("created_at");`,
  );
}

export async function down(_args: MigrateDownArgs): Promise<void> {
  throw new Error('Direct RSVP migration cannot be rolled back automatically.');
}
