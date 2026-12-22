import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-sqlite';

export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.run(
    sql`ALTER TABLE \`leagues\` ADD \`logo_id\` integer REFERENCES \`media\`(\`id\`);`,
  );
  await db.run(
    sql`CREATE INDEX IF NOT EXISTS \`leagues_logo_idx\` ON \`leagues\` (\`logo_id\`);`,
  );
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.run(sql`PRAGMA foreign_keys=OFF;`);
  await db.run(sql`DROP INDEX IF EXISTS \`leagues_logo_idx\`;`);
  await db.run(sql`ALTER TABLE \`leagues\` DROP COLUMN \`logo_id\`;`);
  await db.run(sql`PRAGMA foreign_keys=ON;`);
}
