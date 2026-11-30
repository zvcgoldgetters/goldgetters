import {
  type MigrateDownArgs,
  type MigrateUpArgs,
  sql,
} from '@payloadcms/db-sqlite';

import { isValidCompleteTimestamp } from '../payload/rsvp/timestamps';

async function tableExists(
  db: MigrateUpArgs['db'],
  name: string,
): Promise<boolean> {
  const result = await db.run(
    sql`SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ${name};`,
  );
  return result.rows.length > 0;
}

async function columnNames(db: MigrateUpArgs['db']): Promise<Set<string>> {
  const result = await db.run(sql`PRAGMA table_info('rsvp_events');`);
  return new Set(
    result.rows.map((row) => String((row as { name?: unknown }).name ?? '')),
  );
}

export async function up({ db }: MigrateUpArgs): Promise<void> {
  // This migration is safe to retry after an interrupted run: each step is
  // guarded by the schema state it needs, so a drop that already committed is
  // simply skipped on the next attempt.
  const hasRelationships = await tableExists(db, 'rsvp_events_rels');
  if (hasRelationships) {
    // Do not lose event-specific management access. Role changes are an
    // explicit administrative decision.
    const unexpected = await db.run(
      sql`SELECT COUNT(*) AS count FROM rsvp_events_rels WHERE path <> 'organizers' OR path IS NULL;`,
    );
    if (Number(unexpected.rows[0]?.count ?? 0) > 0) {
      throw new Error(
        'RSVP simplification stopped: unexpected relationships require reconciliation.',
      );
    }
    const unresolved = await db.run(
      sql`SELECT COUNT(*) AS count FROM rsvp_events_rels AS rel LEFT JOIN users AS u ON u.id = rel.users_id WHERE rel.path = 'organizers' AND (u.id IS NULL OR NOT EXISTS (SELECT 1 FROM json_each(CASE WHEN json_valid(u.roles) THEN u.roles ELSE '[]' END) WHERE value IN ('administrator', 'team-manager')));`,
    );
    if (Number(unresolved.rows[0]?.count ?? 0) > 0) {
      throw new Error(
        'RSVP simplification stopped: organizers without a manager role require reconciliation.',
      );
    }
  }

  const columns = await columnNames(db);
  if (columns.has('invitation_status')) {
    const inconsistent = await db.run(
      sql`SELECT COUNT(*) AS count FROM rsvp_events WHERE invitation_status IS NULL OR invitation_status NOT IN ('draft', 'sent') OR (invitation_status = 'sent' AND (invitation_sent_at IS NULL OR trim(invitation_sent_at) = '')) OR (invitation_status = 'draft' AND invitation_sent_at IS NOT NULL);`,
    );
    if (Number(inconsistent.rows[0]?.count ?? 0) > 0) {
      throw new Error(
        'RSVP simplification stopped: invitation status and sent date require reconciliation.',
      );
    }
  }
  if (columns.has('invitation_sent_at')) {
    const sentDates = await db.run(
      sql`SELECT invitation_sent_at FROM rsvp_events WHERE invitation_sent_at IS NOT NULL;`,
    );
    if (
      sentDates.rows.some(
        (row) => !isValidCompleteTimestamp(row.invitation_sent_at),
      )
    ) {
      throw new Error(
        'RSVP simplification stopped: incomplete sent timestamps require reconciliation.',
      );
    }
  }

  // All reconciliation checks must finish before the first destructive write.
  if (hasRelationships) {
    await db.run(sql`DROP TABLE rsvp_events_rels;`);
  }

  const remaining = await columnNames(db);
  if (remaining.has('guest_list_visibility')) {
    await db.run(
      sql`ALTER TABLE rsvp_events DROP COLUMN guest_list_visibility;`,
    );
  }
  if (remaining.has('invitation_status')) {
    await db.run(sql`ALTER TABLE rsvp_events DROP COLUMN invitation_status;`);
  }
}

export async function down(_args: MigrateDownArgs): Promise<void> {
  throw new Error(
    'RSVP simplification cannot be rolled back automatically; restore a verified backup.',
  );
}
