import {
  type MigrateDownArgs,
  type MigrateUpArgs,
  sql,
} from '@payloadcms/db-sqlite';

export async function up({ db }: MigrateUpArgs): Promise<void> {
  // Do not lose event-specific management access. Role changes are an explicit administrative decision.
  const unexpected = await db.run(
    sql`SELECT COUNT(*) AS count FROM rsvp_events_rels WHERE path <> 'organizers' OR path IS NULL;`,
  );
  if (Number(unexpected.rows[0]?.count ?? 0) > 0)
    throw new Error(
      'RSVP simplification stopped: unexpected relationships require reconciliation.',
    );
  const unresolved = await db.run(
    sql`SELECT COUNT(*) AS count FROM rsvp_events_rels AS rel LEFT JOIN users AS u ON u.id = rel.users_id WHERE rel.path = 'organizers' AND (u.id IS NULL OR NOT EXISTS (SELECT 1 FROM json_each(CASE WHEN json_valid(u.roles) THEN u.roles ELSE '[]' END) WHERE value IN ('administrator', 'team-manager')));`,
  );
  if (Number(unresolved.rows[0]?.count ?? 0) > 0)
    throw new Error(
      'RSVP simplification stopped: organizers without a manager role require reconciliation.',
    );
  const inconsistent = await db.run(
    sql`SELECT COUNT(*) AS count FROM rsvp_events WHERE invitation_status NOT IN ('draft', 'sent') OR (invitation_status = 'sent' AND (invitation_sent_at IS NULL OR trim(invitation_sent_at) = '')) OR (invitation_status = 'draft' AND invitation_sent_at IS NOT NULL) OR (invitation_sent_at IS NOT NULL AND datetime(invitation_sent_at) IS NULL);`,
  );
  if (Number(inconsistent.rows[0]?.count ?? 0) > 0)
    throw new Error(
      'RSVP simplification stopped: invitation status and sent date require reconciliation.',
    );
  await db.run(sql`DROP TABLE rsvp_events_rels;`);
  await db.run(sql`ALTER TABLE rsvp_events DROP COLUMN guest_list_visibility;`);
  await db.run(sql`ALTER TABLE rsvp_events DROP COLUMN invitation_status;`);
}
export async function down(_args: MigrateDownArgs): Promise<void> {
  throw new Error(
    'RSVP simplification cannot be rolled back automatically; restore a verified backup.',
  );
}
