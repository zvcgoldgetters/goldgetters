import {
  type MigrateDownArgs,
  type MigrateUpArgs,
  sql,
} from '@payloadcms/db-sqlite';

export async function up({ db }: MigrateUpArgs): Promise<void> {
  const columns = await db.run(sql`PRAGMA table_info(players)`);
  if (columns.rows.some((row) => row.name === 'photo_import_suppressed')) {
    await db.run(sql`ALTER TABLE players DROP COLUMN photo_import_suppressed`);
  }
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  // Rollback recreates the column with default 0; the previous suppression
  // choices are not recoverable.
  const columns = await db.run(sql`PRAGMA table_info(players)`);
  if (!columns.rows.some((row) => row.name === 'photo_import_suppressed')) {
    await db.run(
      sql`ALTER TABLE players ADD COLUMN photo_import_suppressed integer NOT NULL DEFAULT 0`,
    );
  }
}
