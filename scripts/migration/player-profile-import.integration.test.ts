// @vitest-environment node
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { getPayload } from 'payload';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { loadPayloadInput } from './payload-input';
import { runPayloadRecords } from './payload-run';

const repositoryRoot = fileURLToPath(new URL('../../', import.meta.url));
const directory = mkdtempSync(
  join(tmpdir(), 'goldgetters-player-profile-e2e-'),
);
const TEST_TIMEOUT_MS = 120_000;

const DRUPAL_PLAYER_PROFILE_SQL = `
CREATE TABLE \`users\` (
  \`uid\` int(10) unsigned NOT NULL,
  \`name\` varchar(60) NOT NULL,
  \`pass\` varchar(128) NOT NULL,
  \`mail\` varchar(254) DEFAULT '',
  \`status\` tinyint(4) NOT NULL DEFAULT '0',
  \`picture\` int(10) unsigned NOT NULL DEFAULT '0',
  PRIMARY KEY (\`uid\`)
) ENGINE=InnoDB;

CREATE TABLE \`role\` (
  \`rid\` int(10) unsigned NOT NULL,
  \`name\` varchar(64) NOT NULL,
  PRIMARY KEY (\`rid\`)
) ENGINE=InnoDB;

CREATE TABLE \`users_roles\` (
  \`uid\` int(10) unsigned NOT NULL,
  \`rid\` int(10) unsigned NOT NULL
) ENGINE=InnoDB;

CREATE TABLE \`field_data_field_gebruiker_reserve\` (
  \`entity_type\` varchar(128) NOT NULL,
  \`bundle\` varchar(128) NOT NULL,
  \`deleted\` tinyint(4) NOT NULL,
  \`entity_id\` int(10) unsigned NOT NULL,
  \`field_gebruiker_reserve_value\` int(11) DEFAULT NULL
) ENGINE=InnoDB;

CREATE TABLE \`field_data_field_gebruiker_rugnummer\` (
  \`entity_type\` varchar(128) NOT NULL,
  \`bundle\` varchar(128) NOT NULL,
  \`deleted\` tinyint(4) NOT NULL,
  \`entity_id\` int(10) unsigned NOT NULL,
  \`field_gebruiker_rugnummer_value\` int(11) DEFAULT NULL
) ENGINE=InnoDB;

CREATE TABLE \`field_data_field_gebruiker_positie\` (
  \`entity_type\` varchar(128) NOT NULL,
  \`bundle\` varchar(128) NOT NULL,
  \`deleted\` tinyint(4) NOT NULL,
  \`entity_id\` int(10) unsigned NOT NULL,
  \`field_gebruiker_positie_value\` varchar(64) DEFAULT NULL
) ENGINE=InnoDB;

CREATE TABLE \`field_data_field_gebruiker_functie\` (
  \`entity_type\` varchar(128) NOT NULL,
  \`bundle\` varchar(128) NOT NULL,
  \`deleted\` tinyint(4) NOT NULL,
  \`entity_id\` int(10) unsigned NOT NULL,
  \`field_gebruiker_functie_value\` varchar(64) DEFAULT NULL
) ENGINE=InnoDB;

CREATE TABLE \`field_data_field_gebruiker_licentie\` (
  \`entity_type\` varchar(128) NOT NULL,
  \`bundle\` varchar(128) NOT NULL,
  \`deleted\` tinyint(4) NOT NULL,
  \`entity_id\` int(10) unsigned NOT NULL,
  \`field_gebruiker_licentie_value\` varchar(64) DEFAULT NULL
) ENGINE=InnoDB;

CREATE TABLE \`field_data_field_gebruiker_aansluiting\` (
  \`entity_type\` varchar(128) NOT NULL,
  \`bundle\` varchar(128) NOT NULL,
  \`deleted\` tinyint(4) NOT NULL,
  \`entity_id\` int(10) unsigned NOT NULL,
  \`field_gebruiker_aansluiting_value\` varchar(32) DEFAULT NULL
) ENGINE=InnoDB;

CREATE TABLE \`field_data_field_gebruiker_geboortedatum\` (
  \`entity_type\` varchar(128) NOT NULL,
  \`bundle\` varchar(128) NOT NULL,
  \`deleted\` tinyint(4) NOT NULL,
  \`entity_id\` int(10) unsigned NOT NULL,
  \`field_gebruiker_geboortedatum_value\` varchar(32) DEFAULT NULL
) ENGINE=InnoDB;

INSERT INTO \`role\` VALUES (2,'authenticated user'),(4,'speler');
INSERT INTO \`users\` VALUES
(0,'','','',0,0),
(14,'Bram Active','$S$secret-14','bram@example.invalid',1,42),
(15,'Rik Reserve','$S$secret-15','rik@example.invalid',1,0),
(154,'Henk Past','$S$secret-154','henk@example.invalid',0,0);

INSERT INTO \`users_roles\` VALUES (14,4),(15,4),(154,4);
INSERT INTO \`field_data_field_gebruiker_reserve\` VALUES
('user','user',0,14,0),
('user','user',0,15,1);
INSERT INTO \`field_data_field_gebruiker_rugnummer\` VALUES
('user','user',0,14,10),
('user','user',0,15,21);
INSERT INTO \`field_data_field_gebruiker_positie\` VALUES
('user','user',0,14,'Veldspeler'),
('user','user',0,15,'Doelman');
INSERT INTO \`field_data_field_gebruiker_functie\` VALUES
('user','user',0,14,'Kapitein'),
('user','user',0,15,'Speler');
INSERT INTO \`field_data_field_gebruiker_licentie\` VALUES
('user','user',0,14,'speler'),
('user','user',0,15,'geen');
INSERT INTO \`field_data_field_gebruiker_aansluiting\` VALUES
('user','user',0,14,'2018-09-01 00:00:00');
INSERT INTO \`field_data_field_gebruiker_geboortedatum\` VALUES
('user','user',0,14,'1994-05-12 00:00:00');
`;

// eslint-disable-next-line functional/no-let
let payload: Awaited<ReturnType<typeof getPayload>>;

describe('player profile extract -> validate -> dry-run import reconciliation', () => {
  beforeAll(async () => {
    vi.stubEnv('DATABASE_URI', `file:${join(directory, 'payload.db')}`);
    vi.stubEnv('PAYLOAD_SECRET', 'synthetic-player-profile-import-secret');
    vi.stubEnv('PAYLOAD_IMPORT_TRANSACTIONS', 'true');
    execFileSync('npm', ['run', 'migrate'], {
      cwd: repositoryRoot,
      env: process.env,
      stdio: 'pipe',
    });
    vi.stubEnv('PAYLOAD_MIGRATING', 'true');
    const { default: config } = await import('../../payload.config');
    payload = await getPayload({ config: await config });
  }, TEST_TIMEOUT_MS);

  afterAll(async () => {
    await payload?.destroy();
    vi.unstubAllEnvs();
    rmSync(directory, { recursive: true, force: true });
  });

  it(
    'runs a repeatable, non-destructive dry-run and reconciles enriched player profile fields',
    async () => {
      const sqlPath = join(directory, 'drupal.sql');
      const outputPath = join(directory, 'drupal-user-players.json');
      const reportPath = join(directory, 'report.json');
      const manifestPath = join(directory, 'manifest.json');
      const configPath = join(directory, 'import-config.json');

      writeFileSync(sqlPath, DRUPAL_PLAYER_PROFILE_SQL);
      execFileSync(
        'python3',
        [
          join(
            repositoryRoot,
            'scripts/migration/extract_drupal_user_players.py',
          ),
          '--sql',
          sqlPath,
          '--output',
          outputPath,
          '--report',
          reportPath,
        ],
        { stdio: 'pipe' },
      );

      const report = JSON.parse(readFileSync(reportPath, 'utf8')) as {
        ['selected_count']: number;
        ['counts_by_status']: Record<string, number>;
        ['field_counts']: Record<string, number>;
      };
      expect(report.selected_count).toBe(3);
      expect(report.counts_by_status).toMatchObject({
        active: 1,
        reserve: 1,
        historical: 1,
      });
      expect(report.field_counts).toMatchObject({
        ['shirt_number']: 2,
        position: 2,
        ['club_role']: 2,
        ['license_status']: 1,
        ['joined_at']: 1,
        ['birth_date']: 1,
        ['legacy_picture_fid']: 1,
      });

      const projectionBytes = readFileSync(outputPath);
      const manifest = JSON.stringify({
        ['schema_version']: 1,
        ['exported_at']: '2026-12-19T00:00:00Z',
        artifacts: [
          {
            path: outputPath,
            size: projectionBytes.byteLength,
            sha256: createHash('sha256').update(projectionBytes).digest('hex'),
          },
        ],
      });
      writeFileSync(manifestPath, manifest);
      writeFileSync(
        configPath,
        JSON.stringify({
          ['schema_version']: 1,
          environment: 'local',
          ['manifest_id']: `sha256:${createHash('sha256').update(manifest).digest('hex')}`,
          ['manifest_path']: manifestPath,
          collections: [{ name: 'drupal-user-players', path: outputPath }],
        }),
      );

      const loaded = await loadPayloadInput(configPath);
      expect(loaded.records).toHaveLength(3);
      expect(loaded.records[0]?.data).toEqual({
        name: 'Bram Active',
        status: 'active',
        shirtNumber: 10,
        position: 'outfield',
        clubRole: 'captain',
        licenseStatus: 'player',
        joinedAt: '2018-09-01T00:00:00.000Z',
        birthDate: '1994-05-12T00:00:00.000Z',
      });

      // Repeat dry-run twice: non-destructive and identical reconciliation counts
      const firstDryRun = await runPayloadRecords(payload, {
        manifestId: loaded.manifestId,
        sourceTimestamp: loaded.sourceTimestamp,
        environment: loaded.environment,
        dryRun: true,
        records: loaded.records,
      });
      const secondDryRun = await runPayloadRecords(payload, {
        manifestId: loaded.manifestId,
        sourceTimestamp: loaded.sourceTimestamp,
        environment: loaded.environment,
        dryRun: true,
        records: loaded.records,
      });

      [firstDryRun, secondDryRun].forEach((result) => {
        expect(result.summary.errors).toBe(0);
        expect(result.summary.seen).toBe(3);
        expect(result.summary.creates).toBe(3);
        expect(result.summary.updates).toBe(0);
        expect(result.summary.unresolvedReferences).toBe(0);
      });

      const playersAfterDryRun = await payload.count({
        collection: 'players',
        overrideAccess: true,
      });
      expect(playersAfterDryRun.totalDocs).toBe(0);

      // Apply once and re-run to verify idempotent persistence of all profile fields
      const applied = await runPayloadRecords(payload, {
        manifestId: loaded.manifestId,
        sourceTimestamp: loaded.sourceTimestamp,
        environment: loaded.environment,
        dryRun: false,
        records: loaded.records,
      });
      expect(applied.summary.errors).toBe(0);
      expect(applied.summary.creates).toBe(3);

      const rerun = await runPayloadRecords(payload, {
        manifestId: loaded.manifestId,
        sourceTimestamp: loaded.sourceTimestamp,
        environment: loaded.environment,
        dryRun: false,
        records: loaded.records,
      });
      expect(rerun.summary.errors).toBe(0);
      expect(rerun.summary.unchanged).toBe(3);

      const savedPlayers = await payload.find({
        collection: 'players',
        limit: 10,
        overrideAccess: true,
        sort: 'name',
      });
      const bram = savedPlayers.docs.find((doc) => doc.name === 'Bram Active');
      expect(bram).toMatchObject({
        name: 'Bram Active',
        status: 'active',
        shirtNumber: 10,
        position: 'outfield',
        clubRole: 'captain',
        licenseStatus: 'player',
      });
      expect(String(bram?.joinedAt)).toMatch(/^2018-09-01/);
      expect(String(bram?.birthDate)).toMatch(/^1994-05-12/);
    },
    TEST_TIMEOUT_MS,
  );
});
