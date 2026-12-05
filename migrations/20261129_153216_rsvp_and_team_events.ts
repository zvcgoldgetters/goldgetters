import { MigrateDownArgs, MigrateUpArgs, sql } from '@payloadcms/db-sqlite';

type ColumnMetadata = {
  name: string;
  notnull: boolean;
};

const targetRsvpEventColumns = [
  'id',
  'title',
  'team_event_id',
  'response_deadline',
  'allow_maybe',
  'guest_list_visibility',
  'invitation_status',
  'invitation_sent_at',
  'updated_at',
  'created_at',
] as const;

const targetRsvpEventsRelsColumns = [
  'id',
  'order',
  'parent_id',
  'path',
  'users_id',
] as const;

const targetRsvpResponseColumns = [
  'id',
  'rsvp_event_id',
  'user_id',
  'response',
  'comment',
  'invited_at',
  'received_at',
  'responded_at',
  'actual_attendance',
  'token_hash',
  'token_expires_at',
  'token_revoked_at',
  'token_last_used_at',
  'updated_at',
  'created_at',
] as const;

async function tableExists(
  db: MigrateUpArgs['db'],
  tableName: string,
): Promise<boolean> {
  const result = await db.run(
    sql`SELECT \`name\` FROM \`sqlite_master\` WHERE \`type\` = 'table' AND \`name\` = ${tableName};`,
  );
  return result.rows.length > 0;
}

async function getTableColumns(
  db: MigrateUpArgs['db'],
  tableName: string,
): Promise<Map<string, ColumnMetadata>> {
  const result = await db.run(sql.raw(`PRAGMA table_info('${tableName}');`));
  return new Map(
    result.rows.map((row) => {
      const typedRow = row as { name?: unknown; notnull?: unknown };
      const name = String(typedRow.name ?? '');
      return [
        name,
        {
          name,
          notnull: Number(typedRow.notnull) === 1,
        },
      ];
    }),
  );
}

function matchesExactColumns(
  columns: Map<string, ColumnMetadata>,
  expectedNames: readonly string[],
): boolean {
  return (
    columns.size === expectedNames.length &&
    expectedNames.every((name) => columns.has(name))
  );
}

function optionalColumnExpr(
  columns: Map<string, ColumnMetadata>,
  columnName: string,
  tableAlias?: string,
): string {
  if (!columns.has(columnName)) {
    return 'NULL';
  }
  return tableAlias
    ? `\`${tableAlias}\`.\`${columnName}\``
    : `\`${columnName}\``;
}

function timestampColumnExpr(
  columns: Map<string, ColumnMetadata>,
  columnName: string,
  tableAlias?: string,
): string {
  const fallback = "strftime('%Y-%m-%dT%H:%M:%fZ', 'now')";
  if (!columns.has(columnName)) {
    return fallback;
  }
  const colRef = tableAlias
    ? `\`${tableAlias}\`.\`${columnName}\``
    : `\`${columnName}\``;
  return `COALESCE(${colRef}, ${fallback})`;
}

export async function up({ db }: MigrateUpArgs): Promise<void> {
  // Stop before this migration writes if existing schedules or RSVPs need mapping.
  for (const table of [
    'team_events',
    'rsvp_events',
    'rsvp_events_rels',
    'rsvp_responses',
  ]) {
    if (!(await tableExists(db, table))) continue;
    const result = await db.run(
      sql.raw(`SELECT COUNT(*) AS count FROM "${table}";`),
    );
    if (Number(result.rows[0]?.count ?? 0) > 0) {
      throw new Error(
        `Direct RSVP migration stopped: ${table} contains records requiring reconciliation.`,
      );
    }
  }
  // Legacy preview schemas can contain fields and identities that the new
  // schema cannot represent. Require reconciliation before changing anything.
  for (const [table, expected] of [
    ['rsvp_events', targetRsvpEventColumns],
    ['rsvp_events_rels', targetRsvpEventsRelsColumns],
    ['rsvp_responses', targetRsvpResponseColumns],
  ] as const) {
    if (!(await tableExists(db, table))) continue;
    const columns = await getTableColumns(db, table);
    if (
      matchesExactColumns(columns, expected) &&
      (table !== 'rsvp_responses' || columns.get('user_id')?.notnull)
    )
      continue;
    const result = await db.run(
      sql.raw(`SELECT COUNT(*) AS count FROM \`${table}\`;`),
    );
    if (Number(result.rows[0]?.count ?? 0) > 0) {
      throw new Error(
        `RSVP migration stopped: ${table} contains legacy records requiring reconciliation before conversion.`,
      );
    }
  }
  if (await tableExists(db, 'rsvp_events_rels')) {
    const columns = await getTableColumns(db, 'rsvp_events_rels');
    if (columns.has('path')) {
      const result = await db.run(
        sql`SELECT COUNT(*) AS count FROM \`rsvp_events_rels\` WHERE \`path\` != 'organizers';`,
      );
      if (Number(result.rows[0]?.count ?? 0) > 0) {
        throw new Error(
          'RSVP migration stopped: event relationships require reconciliation.',
        );
      }
    }
  }
  for (const table of [
    '__migration_rsvp_responses_backup',
    '__migration_rsvp_events_rels_backup',
    '__migration_rsvp_events_backup',
  ]) {
    if (!(await tableExists(db, table))) continue;
    const result = await db.run(
      sql.raw(`SELECT COUNT(*) AS count FROM \`${table}\`;`),
    );
    if (Number(result.rows[0]?.count ?? 0) > 0) {
      throw new Error(
        `RSVP migration stopped: ${table} requires reconciliation.`,
      );
    }
  }
  const teamEventColumns = await getTableColumns(db, 'team_events');
  if (!teamEventColumns.has('ends_at')) {
    await db.run(sql`ALTER TABLE \`team_events\` ADD \`ends_at\` text;`);
  }
  if (!teamEventColumns.has('location')) {
    await db.run(sql`ALTER TABLE \`team_events\` ADD \`location\` text;`);
  }
  if (!teamEventColumns.has('match_id')) {
    await db.run(
      sql`ALTER TABLE \`team_events\` ADD \`match_id\` integer REFERENCES matches(id) ON DELETE SET NULL;`,
    );
  }
  if (!teamEventColumns.has('status')) {
    await db.run(
      sql`ALTER TABLE \`team_events\` ADD \`status\` text DEFAULT 'scheduled';`,
    );
  }
  await db.run(
    sql`CREATE UNIQUE INDEX IF NOT EXISTS \`team_events_match_idx\` ON \`team_events\` (\`match_id\`);`,
  );

  const rsvpEventsExists = await tableExists(db, 'rsvp_events');
  const rsvpEventsRelsExists = await tableExists(db, 'rsvp_events_rels');
  const rsvpResponsesExists = await tableExists(db, 'rsvp_responses');

  const rsvpEventsCols = rsvpEventsExists
    ? await getTableColumns(db, 'rsvp_events')
    : new Map<string, ColumnMetadata>();
  const rsvpEventsRelsCols = rsvpEventsRelsExists
    ? await getTableColumns(db, 'rsvp_events_rels')
    : new Map<string, ColumnMetadata>();
  const rsvpResponsesCols = rsvpResponsesExists
    ? await getTableColumns(db, 'rsvp_responses')
    : new Map<string, ColumnMetadata>();

  const rebuildRsvpEvents =
    rsvpEventsExists &&
    !matchesExactColumns(rsvpEventsCols, targetRsvpEventColumns);
  const rebuildRsvpEventsRels =
    rsvpEventsRelsExists &&
    (rebuildRsvpEvents ||
      !matchesExactColumns(rsvpEventsRelsCols, targetRsvpEventsRelsColumns));
  const rebuildRsvpResponses =
    rsvpResponsesExists &&
    (rebuildRsvpEvents ||
      !matchesExactColumns(rsvpResponsesCols, targetRsvpResponseColumns) ||
      !rsvpResponsesCols.get('user_id')?.notnull);

  if (
    (rebuildRsvpEvents || rebuildRsvpResponses) &&
    (await tableExists(db, 'payload_locked_documents_rels'))
  ) {
    const lockedCols = await getTableColumns(
      db,
      'payload_locked_documents_rels',
    );
    if (rebuildRsvpResponses && lockedCols.has('rsvp_responses_id')) {
      await db.run(
        sql`UPDATE \`payload_locked_documents_rels\` SET \`rsvp_responses_id\` = NULL WHERE \`rsvp_responses_id\` IS NOT NULL;`,
      );
    }
    if (rebuildRsvpEvents && lockedCols.has('rsvp_events_id')) {
      await db.run(
        sql`UPDATE \`payload_locked_documents_rels\` SET \`rsvp_events_id\` = NULL WHERE \`rsvp_events_id\` IS NOT NULL;`,
      );
    }
  }

  await db.run(
    sql`DROP TABLE IF EXISTS \`__migration_rsvp_responses_backup\`;`,
  );
  await db.run(
    sql`DROP TABLE IF EXISTS \`__migration_rsvp_events_rels_backup\`;`,
  );
  await db.run(sql`DROP TABLE IF EXISTS \`__migration_rsvp_events_backup\`;`);

  if (rebuildRsvpResponses) {
    await db.run(sql`CREATE TABLE \`__migration_rsvp_responses_backup\` (
    	\`id\` integer,
    	\`rsvp_event_id\` integer,
    	\`user_id\` integer,
    	\`response\` text,
    	\`comment\` text,
    	\`invited_at\` text,
    	\`received_at\` text,
    	\`responded_at\` text,
    	\`actual_attendance\` text,
    	\`token_hash\` text,
    	\`token_expires_at\` text,
    	\`token_revoked_at\` text,
    	\`token_last_used_at\` text,
    	\`updated_at\` text,
    	\`created_at\` text
    );`);

    const userCandidates: string[] = [];
    if (rsvpResponsesCols.has('user_id')) {
      userCandidates.push('`rsvp_responses`.`user_id`');
    }
    if (rsvpResponsesCols.has('invitee_id')) {
      userCandidates.push('`rsvp_responses`.`invitee_id`');
    }
    if (
      rsvpResponsesCols.has('player_id') &&
      (await tableExists(db, 'players'))
    ) {
      const playerCols = await getTableColumns(db, 'players');
      if (playerCols.has('user_id')) {
        userCandidates.push(
          '(SELECT `p`.`user_id` FROM `players` AS `p` WHERE `p`.`id` = `rsvp_responses`.`player_id` LIMIT 1)',
        );
      }
    }

    if (rsvpResponsesCols.has('rsvp_event_id') && userCandidates.length > 0) {
      const resolvedUserIdExpr =
        userCandidates.length === 1
          ? userCandidates[0]
          : `COALESCE(${userCandidates.join(', ')})`;
      const responseExpr = rsvpResponsesCols.has('response')
        ? "COALESCE(`rsvp_responses`.`response`, 'none')"
        : "'none'";

      await db.run(
        sql.raw(`
          INSERT INTO \`__migration_rsvp_responses_backup\` (
            \`id\`,
            \`rsvp_event_id\`,
            \`user_id\`,
            \`response\`,
            \`comment\`,
            \`invited_at\`,
            \`received_at\`,
            \`responded_at\`,
            \`actual_attendance\`,
            \`token_hash\`,
            \`token_expires_at\`,
            \`token_revoked_at\`,
            \`token_last_used_at\`,
            \`updated_at\`,
            \`created_at\`
          )
          SELECT
            \`rsvp_responses\`.\`id\`,
            \`rsvp_responses\`.\`rsvp_event_id\`,
            ${resolvedUserIdExpr},
            ${responseExpr},
            ${optionalColumnExpr(rsvpResponsesCols, 'comment', 'rsvp_responses')},
            ${optionalColumnExpr(rsvpResponsesCols, 'invited_at', 'rsvp_responses')},
            ${optionalColumnExpr(rsvpResponsesCols, 'received_at', 'rsvp_responses')},
            ${optionalColumnExpr(rsvpResponsesCols, 'responded_at', 'rsvp_responses')},
            ${optionalColumnExpr(rsvpResponsesCols, 'actual_attendance', 'rsvp_responses')},
            ${optionalColumnExpr(rsvpResponsesCols, 'token_hash', 'rsvp_responses')},
            ${optionalColumnExpr(rsvpResponsesCols, 'token_expires_at', 'rsvp_responses')},
            ${optionalColumnExpr(rsvpResponsesCols, 'token_revoked_at', 'rsvp_responses')},
            ${optionalColumnExpr(rsvpResponsesCols, 'token_last_used_at', 'rsvp_responses')},
            ${timestampColumnExpr(rsvpResponsesCols, 'updated_at', 'rsvp_responses')},
            ${timestampColumnExpr(rsvpResponsesCols, 'created_at', 'rsvp_responses')}
          FROM \`rsvp_responses\`
          WHERE \`rsvp_responses\`.\`rsvp_event_id\` IS NOT NULL
            AND (${resolvedUserIdExpr}) IS NOT NULL;
        `),
      );
    }

    await db.run(sql`DROP TABLE \`rsvp_responses\`;`);
  }

  if (rebuildRsvpEventsRels) {
    await db.run(sql`CREATE TABLE \`__migration_rsvp_events_rels_backup\` (
    	\`id\` integer,
    	\`order\` integer,
    	\`parent_id\` integer,
    	\`path\` text,
    	\`users_id\` integer
    );`);

    if (rsvpEventsRelsCols.has('parent_id') && rsvpEventsRelsCols.has('path')) {
      await db.run(
        sql.raw(`
          INSERT INTO \`__migration_rsvp_events_rels_backup\` (
            \`id\`,
            \`order\`,
            \`parent_id\`,
            \`path\`,
            \`users_id\`
          )
          SELECT
            \`id\`,
            ${optionalColumnExpr(rsvpEventsRelsCols, 'order')},
            \`parent_id\`,
            \`path\`,
            ${optionalColumnExpr(rsvpEventsRelsCols, 'users_id')}
          FROM \`rsvp_events_rels\`
          WHERE \`path\` = 'organizers';
        `),
      );
    }

    await db.run(sql`DROP TABLE \`rsvp_events_rels\`;`);
  }

  if (rebuildRsvpEvents) {
    await db.run(sql`CREATE TABLE \`__migration_rsvp_events_backup\` (
    	\`id\` integer,
    	\`title\` text,
    	\`team_event_id\` integer,
    	\`response_deadline\` text,
    	\`allow_maybe\` integer,
    	\`guest_list_visibility\` text,
    	\`invitation_status\` text,
    	\`invitation_sent_at\` text,
    	\`updated_at\` text,
    	\`created_at\` text
    );`);

    if (rsvpEventsCols.has('team_event_id')) {
      const allowMaybeExpr = rsvpEventsCols.has('allow_maybe')
        ? 'COALESCE(`allow_maybe`, 1)'
        : '1';
      const visibilityExpr = rsvpEventsCols.has('guest_list_visibility')
        ? "COALESCE(`guest_list_visibility`, 'invitees')"
        : "'invitees'";
      const hasSentAt = rsvpEventsCols.has('invitation_sent_at');
      const sentAtExpr = hasSentAt ? '`invitation_sent_at` IS NOT NULL' : '0';
      // Legacy 'review' is not a real state: map it to 'draft'. A missing or
      // unrecognised status is derived from the authoritative sent timestamp.
      const invitationStatusExpr = rsvpEventsCols.has('invitation_status')
        ? `CASE WHEN \`invitation_status\` = 'sent' THEN 'sent' WHEN \`invitation_status\` IN ('draft', 'review') THEN 'draft' WHEN ${sentAtExpr} THEN 'sent' ELSE 'draft' END`
        : `'draft'`;

      await db.run(
        sql.raw(`
          INSERT INTO \`__migration_rsvp_events_backup\` (
            \`id\`,
            \`title\`,
            \`team_event_id\`,
            \`response_deadline\`,
            \`allow_maybe\`,
            \`guest_list_visibility\`,
            \`invitation_status\`,
            \`invitation_sent_at\`,
            \`updated_at\`,
            \`created_at\`
          )
          SELECT
            \`id\`,
            ${optionalColumnExpr(rsvpEventsCols, 'title')},
            \`team_event_id\`,
            ${optionalColumnExpr(rsvpEventsCols, 'response_deadline')},
            ${allowMaybeExpr},
            ${visibilityExpr},
            ${invitationStatusExpr},
            ${optionalColumnExpr(rsvpEventsCols, 'invitation_sent_at')},
            ${timestampColumnExpr(rsvpEventsCols, 'updated_at')},
            ${timestampColumnExpr(rsvpEventsCols, 'created_at')}
          FROM \`rsvp_events\`
          WHERE \`team_event_id\` IS NOT NULL
            AND \`id\` IN (
              SELECT MAX(\`id\`)
              FROM \`rsvp_events\`
              WHERE \`team_event_id\` IS NOT NULL
              GROUP BY \`team_event_id\`
            );
        `),
      );
    }

    await db.run(sql`DROP TABLE \`rsvp_events\`;`);
  }

  if (!rsvpEventsExists || rebuildRsvpEvents) {
    await db.run(sql`CREATE TABLE \`rsvp_events\` (
    	\`id\` integer PRIMARY KEY NOT NULL,
    	\`title\` text,
    	\`team_event_id\` integer NOT NULL,
    	\`response_deadline\` text,
    	\`allow_maybe\` integer DEFAULT true,
    	\`guest_list_visibility\` text DEFAULT 'invitees' NOT NULL,
    	\`invitation_status\` text DEFAULT 'draft' NOT NULL,
    	\`invitation_sent_at\` text,
    	\`updated_at\` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
    	\`created_at\` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
    	FOREIGN KEY (\`team_event_id\`) REFERENCES \`team_events\`(\`id\`) ON UPDATE no action ON DELETE set null
    );`);
  }

  if (rebuildRsvpEvents) {
    await db.run(
      sql`INSERT INTO \`rsvp_events\` (
        \`id\`,
        \`title\`,
        \`team_event_id\`,
        \`response_deadline\`,
        \`allow_maybe\`,
        \`guest_list_visibility\`,
        \`invitation_status\`,
        \`invitation_sent_at\`,
        \`updated_at\`,
        \`created_at\`
      )
      SELECT
        \`id\`,
        \`title\`,
        \`team_event_id\`,
        \`response_deadline\`,
        \`allow_maybe\`,
        \`guest_list_visibility\`,
        \`invitation_status\`,
        \`invitation_sent_at\`,
        \`updated_at\`,
        \`created_at\`
      FROM \`__migration_rsvp_events_backup\`
      WHERE \`team_event_id\` IN (SELECT \`id\` FROM \`team_events\`);`,
    );
    await db.run(sql`DROP TABLE \`__migration_rsvp_events_backup\`;`);
  }

  await db.run(
    sql`CREATE UNIQUE INDEX IF NOT EXISTS \`rsvp_events_team_event_idx\` ON \`rsvp_events\` (\`team_event_id\`);`,
  );
  await db.run(
    sql`CREATE INDEX IF NOT EXISTS \`rsvp_events_updated_at_idx\` ON \`rsvp_events\` (\`updated_at\`);`,
  );
  await db.run(
    sql`CREATE INDEX IF NOT EXISTS \`rsvp_events_created_at_idx\` ON \`rsvp_events\` (\`created_at\`);`,
  );

  if (!rsvpEventsRelsExists || rebuildRsvpEventsRels) {
    await db.run(sql`CREATE TABLE \`rsvp_events_rels\` (
    	\`id\` integer PRIMARY KEY NOT NULL,
    	\`order\` integer,
    	\`parent_id\` integer NOT NULL,
    	\`path\` text NOT NULL,
    	\`users_id\` integer,
    	FOREIGN KEY (\`parent_id\`) REFERENCES \`rsvp_events\`(\`id\`) ON UPDATE no action ON DELETE cascade,
    	FOREIGN KEY (\`users_id\`) REFERENCES \`users\`(\`id\`) ON UPDATE no action ON DELETE cascade
    );`);
  }

  if (rebuildRsvpEventsRels) {
    await db.run(
      sql`INSERT INTO \`rsvp_events_rels\` (
        \`id\`,
        \`order\`,
        \`parent_id\`,
        \`path\`,
        \`users_id\`
      )
      SELECT
        \`id\`,
        \`order\`,
        \`parent_id\`,
        \`path\`,
        \`users_id\`
      FROM \`__migration_rsvp_events_rels_backup\`
      WHERE \`parent_id\` IN (SELECT \`id\` FROM \`rsvp_events\`)
        AND (\`users_id\` IS NULL OR \`users_id\` IN (SELECT \`id\` FROM \`users\`));`,
    );
    await db.run(sql`DROP TABLE \`__migration_rsvp_events_rels_backup\`;`);
  } else if (rsvpEventsRelsExists) {
    await db.run(
      sql`DELETE FROM \`rsvp_events_rels\` WHERE \`path\` != 'organizers';`,
    );
  }

  await db.run(
    sql`CREATE INDEX IF NOT EXISTS \`rsvp_events_rels_order_idx\` ON \`rsvp_events_rels\` (\`order\`);`,
  );
  await db.run(
    sql`CREATE INDEX IF NOT EXISTS \`rsvp_events_rels_parent_idx\` ON \`rsvp_events_rels\` (\`parent_id\`);`,
  );
  await db.run(
    sql`CREATE INDEX IF NOT EXISTS \`rsvp_events_rels_path_idx\` ON \`rsvp_events_rels\` (\`path\`);`,
  );
  await db.run(
    sql`CREATE INDEX IF NOT EXISTS \`rsvp_events_rels_users_id_idx\` ON \`rsvp_events_rels\` (\`users_id\`);`,
  );

  if (!rsvpResponsesExists || rebuildRsvpResponses) {
    await db.run(sql`CREATE TABLE \`rsvp_responses\` (
    	\`id\` integer PRIMARY KEY NOT NULL,
    	\`rsvp_event_id\` integer NOT NULL,
    	\`user_id\` integer NOT NULL,
    	\`response\` text DEFAULT 'none' NOT NULL,
    	\`comment\` text,
    	\`invited_at\` text,
    	\`received_at\` text,
    	\`responded_at\` text,
    	\`actual_attendance\` text,
    	\`token_hash\` text,
    	\`token_expires_at\` text,
    	\`token_revoked_at\` text,
    	\`token_last_used_at\` text,
    	\`updated_at\` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
    	\`created_at\` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
    	FOREIGN KEY (\`rsvp_event_id\`) REFERENCES \`rsvp_events\`(\`id\`) ON UPDATE no action ON DELETE set null,
    	FOREIGN KEY (\`user_id\`) REFERENCES \`users\`(\`id\`) ON UPDATE no action ON DELETE set null
    );`);
  }

  if (rebuildRsvpResponses) {
    await db.run(
      sql`INSERT INTO \`rsvp_responses\` (
        \`id\`,
        \`rsvp_event_id\`,
        \`user_id\`,
        \`response\`,
        \`comment\`,
        \`invited_at\`,
        \`received_at\`,
        \`responded_at\`,
        \`actual_attendance\`,
        \`token_hash\`,
        \`token_expires_at\`,
        \`token_revoked_at\`,
        \`token_last_used_at\`,
        \`updated_at\`,
        \`created_at\`
      )
      SELECT
        \`id\`,
        \`rsvp_event_id\`,
        \`user_id\`,
        \`response\`,
        \`comment\`,
        \`invited_at\`,
        \`received_at\`,
        \`responded_at\`,
        \`actual_attendance\`,
        \`token_hash\`,
        \`token_expires_at\`,
        \`token_revoked_at\`,
        \`token_last_used_at\`,
        \`updated_at\`,
        \`created_at\`
      FROM \`__migration_rsvp_responses_backup\`
      WHERE \`rsvp_event_id\` IN (SELECT \`id\` FROM \`rsvp_events\`)
        AND \`user_id\` IN (SELECT \`id\` FROM \`users\`)
        AND \`id\` IN (
          SELECT MAX(\`id\`)
          FROM \`__migration_rsvp_responses_backup\`
          WHERE \`rsvp_event_id\` IS NOT NULL AND \`user_id\` IS NOT NULL
          GROUP BY \`rsvp_event_id\`, \`user_id\`
        );`,
    );
    await db.run(sql`DROP TABLE \`__migration_rsvp_responses_backup\`;`);
  }

  await db.run(sql`DROP INDEX IF EXISTS \`rsvpEvent_invitee_idx\`;`);
  await db.run(sql`DROP INDEX IF EXISTS \`rsvpEvent_inviteeEmail_idx\`;`);
  await db.run(sql`DROP INDEX IF EXISTS \`rsvp_responses_invitee_idx\`;`);
  await db.run(sql`DROP INDEX IF EXISTS \`rsvpEvent_player_idx\`;`);
  await db.run(sql`DROP INDEX IF EXISTS \`rsvp_responses_player_idx\`;`);

  await db.run(
    sql`CREATE INDEX IF NOT EXISTS \`rsvp_responses_rsvp_event_idx\` ON \`rsvp_responses\` (\`rsvp_event_id\`);`,
  );
  await db.run(
    sql`CREATE INDEX IF NOT EXISTS \`rsvp_responses_user_idx\` ON \`rsvp_responses\` (\`user_id\`);`,
  );
  await db.run(
    sql`CREATE UNIQUE INDEX IF NOT EXISTS \`rsvp_responses_token_hash_idx\` ON \`rsvp_responses\` (\`token_hash\`);`,
  );
  await db.run(
    sql`CREATE INDEX IF NOT EXISTS \`rsvp_responses_updated_at_idx\` ON \`rsvp_responses\` (\`updated_at\`);`,
  );
  await db.run(
    sql`CREATE INDEX IF NOT EXISTS \`rsvp_responses_created_at_idx\` ON \`rsvp_responses\` (\`created_at\`);`,
  );
  await db.run(
    sql`CREATE UNIQUE INDEX IF NOT EXISTS \`rsvpEvent_user_idx\` ON \`rsvp_responses\` (\`rsvp_event_id\`,\`user_id\`);`,
  );
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.run(sql`DROP TABLE IF EXISTS \`rsvp_responses\`;`);
  await db.run(sql`DROP TABLE IF EXISTS \`rsvp_events_rels\`;`);
  await db.run(sql`DROP TABLE IF EXISTS \`rsvp_events\`;`);
  await db.run(sql`PRAGMA foreign_keys=OFF;`);
  await db.run(sql`CREATE TABLE \`__new_team_events\` (
  	\`id\` integer PRIMARY KEY NOT NULL,
  	\`title\` text NOT NULL,
  	\`date\` text NOT NULL,
  	\`type\` text NOT NULL,
  	\`team_id\` integer,
  	\`venue_id\` integer,
  	\`description\` text,
  	\`updated_at\` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
  	\`created_at\` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
  	FOREIGN KEY (\`team_id\`) REFERENCES \`teams\`(\`id\`) ON UPDATE no action ON DELETE set null,
  	FOREIGN KEY (\`venue_id\`) REFERENCES \`venues\`(\`id\`) ON UPDATE no action ON DELETE set null
  );
  `);
  await db.run(
    sql`INSERT INTO \`__new_team_events\`("id", "title", "date", "type", "team_id", "venue_id", "description", "updated_at", "created_at") SELECT "id", "title", "date", "type", "team_id", "venue_id", "description", "updated_at", "created_at" FROM \`team_events\`;`,
  );
  await db.run(sql`DROP TABLE \`team_events\`;`);
  await db.run(
    sql`ALTER TABLE \`__new_team_events\` RENAME TO \`team_events\`;`,
  );
  await db.run(sql`PRAGMA foreign_keys=ON;`);
  await db.run(
    sql`CREATE INDEX IF NOT EXISTS \`team_events_team_idx\` ON \`team_events\` (\`team_id\`);`,
  );
  await db.run(
    sql`CREATE INDEX IF NOT EXISTS \`team_events_venue_idx\` ON \`team_events\` (\`venue_id\`);`,
  );
  await db.run(
    sql`CREATE INDEX IF NOT EXISTS \`team_events_updated_at_idx\` ON \`team_events\` (\`updated_at\`);`,
  );
  await db.run(
    sql`CREATE INDEX IF NOT EXISTS \`team_events_created_at_idx\` ON \`team_events\` (\`created_at\`);`,
  );
}
