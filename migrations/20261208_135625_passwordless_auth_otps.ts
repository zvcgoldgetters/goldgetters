import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-sqlite';

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.run(sql`CREATE TABLE \`auth_otps\` (
  	\`id\` integer PRIMARY KEY NOT NULL,
  	\`email\` text NOT NULL,
  	\`code_hash\` text NOT NULL,
  	\`expires_at\` text NOT NULL,
  	\`consumed_at\` text,
  	\`attempts\` numeric DEFAULT 0 NOT NULL,
  	\`requested_ip\` text,
  	\`updated_at\` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
  	\`created_at\` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL
  );
  `);
  await db.run(
    sql`CREATE INDEX \`auth_otps_email_idx\` ON \`auth_otps\` (\`email\`);`,
  );
  await db.run(
    sql`CREATE INDEX \`auth_otps_expires_at_idx\` ON \`auth_otps\` (\`expires_at\`);`,
  );
  await db.run(
    sql`CREATE INDEX \`auth_otps_requested_ip_idx\` ON \`auth_otps\` (\`requested_ip\`);`,
  );
  await db.run(
    sql`CREATE INDEX \`auth_otps_updated_at_idx\` ON \`auth_otps\` (\`updated_at\`);`,
  );
  await db.run(
    sql`CREATE INDEX \`auth_otps_created_at_idx\` ON \`auth_otps\` (\`created_at\`);`,
  );
}

export async function down({
  db,
  payload,
  req,
}: MigrateDownArgs): Promise<void> {
  await db.run(sql`DROP TABLE \`auth_otps\`;`);
}
