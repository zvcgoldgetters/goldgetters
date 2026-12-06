import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-sqlite';

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.run(sql`CREATE TABLE \`matches_events\` (
  	\`_order\` integer NOT NULL,
  	\`_parent_id\` integer NOT NULL,
  	\`id\` text PRIMARY KEY NOT NULL,
  	\`event_type\` text DEFAULT 'goal' NOT NULL,
  	\`own_goal\` text DEFAULT 'none' NOT NULL,
  	\`minute\` numeric,
  	\`player_id\` integer,
  	\`assist_player_id\` integer,
  	\`notes\` text,
  	FOREIGN KEY (\`player_id\`) REFERENCES \`players\`(\`id\`) ON UPDATE no action ON DELETE set null,
  	FOREIGN KEY (\`assist_player_id\`) REFERENCES \`players\`(\`id\`) ON UPDATE no action ON DELETE set null,
  	FOREIGN KEY (\`_parent_id\`) REFERENCES \`matches\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );
  `);
  await db.run(
    sql`CREATE INDEX \`matches_events_order_idx\` ON \`matches_events\` (\`_order\`);`,
  );
  await db.run(
    sql`CREATE INDEX \`matches_events_parent_id_idx\` ON \`matches_events\` (\`_parent_id\`);`,
  );
  await db.run(
    sql`CREATE INDEX \`matches_events_player_idx\` ON \`matches_events\` (\`player_id\`);`,
  );
  await db.run(
    sql`CREATE INDEX \`matches_events_assist_player_idx\` ON \`matches_events\` (\`assist_player_id\`);`,
  );
  await db.run(sql`CREATE TABLE \`matches_rels\` (
  	\`id\` integer PRIMARY KEY NOT NULL,
  	\`order\` integer,
  	\`parent_id\` integer NOT NULL,
  	\`path\` text NOT NULL,
  	\`players_id\` integer,
  	FOREIGN KEY (\`parent_id\`) REFERENCES \`matches\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`players_id\`) REFERENCES \`players\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );
  `);
  await db.run(
    sql`CREATE INDEX \`matches_rels_order_idx\` ON \`matches_rels\` (\`order\`);`,
  );
  await db.run(
    sql`CREATE INDEX \`matches_rels_parent_idx\` ON \`matches_rels\` (\`parent_id\`);`,
  );
  await db.run(
    sql`CREATE INDEX \`matches_rels_path_idx\` ON \`matches_rels\` (\`path\`);`,
  );
  await db.run(
    sql`CREATE INDEX \`matches_rels_players_id_idx\` ON \`matches_rels\` (\`players_id\`);`,
  );
}

export async function down({
  db,
  payload,
  req,
}: MigrateDownArgs): Promise<void> {
  await db.run(sql`DROP TABLE \`matches_events\`;`);
  await db.run(sql`DROP TABLE \`matches_rels\`;`);
}
