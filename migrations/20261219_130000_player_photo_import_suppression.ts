import {
  type MigrateDownArgs,
  type MigrateUpArgs,
  sql,
} from '@payloadcms/db-sqlite';

const column = 'photo_import_suppressed';

async function hasColumn(db: MigrateUpArgs['db']): Promise<boolean> {
  const result = await db.run(sql`PRAGMA table_info(players)`);
  return result.rows.some((row) => row.name === column);
}

async function atomic(
  db: MigrateUpArgs['db'],
  req: MigrateUpArgs['req'],
  action: (db: MigrateUpArgs['db']) => Promise<void>,
): Promise<void> {
  if (await req.transactionID) return action(db);
  await db.transaction(async (tx) =>
    action(tx as unknown as MigrateUpArgs['db']),
  );
}

export async function up({ db, req }: MigrateUpArgs): Promise<void> {
  await atomic(db, req, async (tx) => {
    if (!(await hasColumn(tx)))
      await tx.run(
        sql`ALTER TABLE players ADD COLUMN photo_import_suppressed integer NOT NULL DEFAULT 0`,
      );
  });
}

export async function down({ db, req }: MigrateDownArgs): Promise<void> {
  await atomic(db, req, async (tx) => {
    if (!(await hasColumn(tx))) return;
    const result = await tx.run(
      sql`SELECT COUNT(*) AS count FROM players WHERE photo_import_suppressed <> 0`,
    );
    if (Number(result.rows[0]?.count ?? 0) > 0)
      throw new Error(
        'Rollback refused: player photo import suppression settings exist.',
      );
    await tx.run(sql`ALTER TABLE players DROP COLUMN photo_import_suppressed`);
  });
}
