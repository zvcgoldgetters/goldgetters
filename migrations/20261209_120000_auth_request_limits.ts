import {
  type MigrateDownArgs,
  type MigrateUpArgs,
  sql,
} from '@payloadcms/db-sqlite';

export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.run(sql`CREATE TABLE \`auth_login_requests\` (
    \`id\` integer PRIMARY KEY NOT NULL,
    \`request_key\` text NOT NULL,
    \`email\` text NOT NULL,
    \`client_ip\` text NOT NULL,
    \`requested_at\` text NOT NULL,
    \`email_allowed\` integer DEFAULT false NOT NULL,
    \`updated_at\` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
    \`created_at\` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL
  );
  `);
  await db.run(
    sql`CREATE UNIQUE INDEX \`auth_login_requests_request_key_idx\` ON \`auth_login_requests\` (\`request_key\`);`,
  );
  await db.run(
    sql`CREATE INDEX \`auth_login_requests_email_idx\` ON \`auth_login_requests\` (\`email\`);`,
  );
  await db.run(
    sql`CREATE INDEX \`auth_login_requests_client_ip_idx\` ON \`auth_login_requests\` (\`client_ip\`);`,
  );
  await db.run(
    sql`CREATE INDEX \`auth_login_requests_requested_at_idx\` ON \`auth_login_requests\` (\`requested_at\`);`,
  );
  await db.run(
    sql`CREATE INDEX \`auth_login_requests_updated_at_idx\` ON \`auth_login_requests\` (\`updated_at\`);`,
  );
  await db.run(
    sql`CREATE INDEX \`auth_login_requests_created_at_idx\` ON \`auth_login_requests\` (\`created_at\`);`,
  );
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.run(sql`DROP TABLE auth_login_requests;`);
}
