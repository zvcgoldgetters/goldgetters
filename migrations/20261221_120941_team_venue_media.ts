import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-sqlite';

const migrationState = '_migration_team_venue_media_state';

type State = {
  hadTeamLogo: number;
  hadTeamLogoIndex: number;
  hadVenueImage: number;
  hadVenueImageIndex: number;
};

async function tableColumns(
  db: MigrateUpArgs['db'],
  tableName: 'teams' | 'venues',
): Promise<Set<string>> {
  const result = await db.run(sql.raw(`PRAGMA table_info('${tableName}');`));
  return new Set(
    result.rows.map((row) => String((row as { name?: unknown }).name ?? '')),
  );
}

async function tableIndexes(
  db: MigrateUpArgs['db'],
  tableName: 'teams' | 'venues',
): Promise<Set<string>> {
  const result = await db.run(sql.raw(`PRAGMA index_list('${tableName}');`));
  return new Set(
    result.rows.map((row) => String((row as { name?: unknown }).name ?? '')),
  );
}

async function readState(
  db: MigrateDownArgs['db'],
): Promise<State | undefined> {
  const result = await db.run(
    sql`SELECT
      had_team_logo AS hadTeamLogo,
      had_team_logo_index AS hadTeamLogoIndex,
      had_venue_image AS hadVenueImage,
      had_venue_image_index AS hadVenueImageIndex
    FROM ${sql.raw(`\`${migrationState}\``)} WHERE id = 1;`,
  );
  return result.rows[0] as unknown as State | undefined;
}

export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.run(
    sql.raw(`CREATE TABLE IF NOT EXISTS \`${migrationState}\` (
    id integer PRIMARY KEY NOT NULL,
    had_team_logo integer NOT NULL,
    had_team_logo_index integer NOT NULL,
    had_venue_image integer NOT NULL,
    had_venue_image_index integer NOT NULL
  );`),
  );

  const savedState = await readState(db);
  const teamColumns = await tableColumns(db, 'teams');
  const venueColumns = await tableColumns(db, 'venues');
  const teamIndexes = await tableIndexes(db, 'teams');
  const venueIndexes = await tableIndexes(db, 'venues');
  const state = savedState ?? {
    hadTeamLogo: Number(teamColumns.has('logo_id')),
    hadTeamLogoIndex: Number(teamIndexes.has('teams_logo_idx')),
    hadVenueImage: Number(venueColumns.has('image_id')),
    hadVenueImageIndex: Number(venueIndexes.has('venues_image_idx')),
  };

  if (!savedState) {
    await db.run(sql`INSERT INTO ${sql.raw(`\`${migrationState}\``)}
      (id, had_team_logo, had_team_logo_index, had_venue_image, had_venue_image_index)
      VALUES (1, ${state.hadTeamLogo}, ${state.hadTeamLogoIndex}, ${state.hadVenueImage}, ${state.hadVenueImageIndex});`);
  }

  if (!teamColumns.has('logo_id')) {
    await db.run(
      sql`ALTER TABLE \`teams\` ADD \`logo_id\` integer REFERENCES media(id);`,
    );
  }
  if (!teamIndexes.has('teams_logo_idx')) {
    await db.run(
      sql`CREATE INDEX \`teams_logo_idx\` ON \`teams\` (\`logo_id\`);`,
    );
  }
  if (!venueColumns.has('image_id')) {
    await db.run(
      sql`ALTER TABLE \`venues\` ADD \`image_id\` integer REFERENCES media(id);`,
    );
  }
  if (!venueIndexes.has('venues_image_idx')) {
    await db.run(
      sql`CREATE INDEX \`venues_image_idx\` ON \`venues\` (\`image_id\`);`,
    );
  }
}

export async function down({
  db,
  payload,
  req,
}: MigrateDownArgs): Promise<void> {
  const state = await readState(db);
  await db.run(sql`PRAGMA foreign_keys=OFF;`);
  if (state && !state.hadTeamLogoIndex) {
    await db.run(sql`DROP INDEX IF EXISTS \`teams_logo_idx\`;`);
  }
  if (state && !state.hadVenueImageIndex) {
    await db.run(sql`DROP INDEX IF EXISTS \`venues_image_idx\`;`);
  }
  if (state && !state.hadTeamLogo) {
    await db.run(sql`ALTER TABLE \`teams\` DROP COLUMN \`logo_id\`;`);
  }
  if (state && !state.hadVenueImage) {
    await db.run(sql`ALTER TABLE \`venues\` DROP COLUMN \`image_id\`;`);
  }
  await db.run(sql`PRAGMA foreign_keys=ON;`);
  await db.run(sql`DROP TABLE IF EXISTS ${sql.raw(`\`${migrationState}\``)};`);
}
