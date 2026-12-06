// @vitest-environment node
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  chmodSync,
  mkdtempSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { getPayload } from 'payload';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { loadPayloadInput } from './payload-input';
import { runPayloadRecords } from './payload-run';

const directory = mkdtempSync(join(tmpdir(), 'goldgetters-cross-entity-'));
// eslint-disable-next-line functional/no-let
let payload: Awaited<ReturnType<typeof getPayload>>;

const UNIFIED_SQL = `
CREATE TABLE \`users\` (
  \`uid\` int(10) unsigned NOT NULL,
  \`name\` varchar(60) NOT NULL,
  \`mail\` varchar(254) DEFAULT '',
  \`status\` tinyint(4) NOT NULL,
  \`created\` int(11) NOT NULL
);
CREATE TABLE \`role\` (
  \`rid\` int(10) unsigned NOT NULL,
  \`name\` varchar(64) NOT NULL
);
CREATE TABLE \`users_roles\` (
  \`uid\` int(10) unsigned NOT NULL,
  \`rid\` int(10) unsigned NOT NULL
);
CREATE TABLE \`node\` (
  \`nid\` int(10) unsigned NOT NULL,
  \`vid\` int(10) unsigned DEFAULT NULL,
  \`type\` varchar(32) NOT NULL,
  \`title\` varchar(255) NOT NULL,
  \`uid\` int(11) NOT NULL,
  \`status\` int(11) NOT NULL,
  \`created\` int(11) NOT NULL,
  \`changed\` int(11) NOT NULL
);
CREATE TABLE \`field_data_field_gebruiker_reserve\` (
  \`entity_type\` varchar(128) NOT NULL,
  \`bundle\` varchar(128) NOT NULL,
  \`deleted\` tinyint(4) NOT NULL,
  \`entity_id\` int(10) unsigned NOT NULL,
  \`delta\` int(10) unsigned NOT NULL,
  \`field_gebruiker_reserve_value\` int(11)
);
CREATE TABLE \`field_data_field_boeking_speler\` (
  \`entity_type\` varchar(128) NOT NULL,
  \`bundle\` varchar(128) NOT NULL,
  \`deleted\` tinyint(4) NOT NULL,
  \`entity_id\` int(10) unsigned NOT NULL,
  \`delta\` int(10) unsigned NOT NULL,
  \`field_boeking_speler_uid\` int(10) unsigned
);
CREATE TABLE \`field_data_field_wedstrijd_reserve\` (
  \`entity_type\` varchar(128) NOT NULL,
  \`bundle\` varchar(128) NOT NULL,
  \`deleted\` tinyint(4) NOT NULL,
  \`entity_id\` int(10) unsigned NOT NULL,
  \`delta\` int(10) unsigned NOT NULL,
  \`field_wedstrijd_reserve_uid\` int(10) unsigned
);
CREATE TABLE \`field_data_field_liga_type\` (
  \`entity_type\` varchar(128) NOT NULL,
  \`bundle\` varchar(128) NOT NULL,
  \`deleted\` tinyint(4) NOT NULL,
  \`entity_id\` int(10) unsigned NOT NULL,
  \`delta\` int(10) unsigned NOT NULL,
  \`field_liga_type_value\` varchar(255)
);
CREATE TABLE \`field_data_field_liga_website\` (
  \`entity_type\` varchar(128) NOT NULL,
  \`bundle\` varchar(128) NOT NULL,
  \`deleted\` tinyint(4) NOT NULL,
  \`entity_id\` int(10) unsigned NOT NULL,
  \`delta\` int(10) unsigned NOT NULL,
  \`field_liga_website_url\` varchar(255)
);
CREATE TABLE \`field_data_field_zaal_adres\` (
  \`entity_type\` varchar(128) NOT NULL,
  \`bundle\` varchar(128) NOT NULL,
  \`deleted\` tinyint(4) NOT NULL,
  \`entity_id\` int(10) unsigned NOT NULL,
  \`delta\` int(10) unsigned NOT NULL,
  \`field_zaal_adres_value\` varchar(255)
);
CREATE TABLE \`field_data_field_zaal_id\` (
  \`entity_type\` varchar(128) NOT NULL,
  \`bundle\` varchar(128) NOT NULL,
  \`deleted\` tinyint(4) NOT NULL,
  \`entity_id\` int(10) unsigned NOT NULL,
  \`delta\` int(10) unsigned NOT NULL,
  \`field_zaal_id_value\` int(11)
);
CREATE TABLE \`field_data_field_seizoen_periode\` (
  \`entity_type\` varchar(128) NOT NULL,
  \`bundle\` varchar(128) NOT NULL,
  \`deleted\` tinyint(4) NOT NULL,
  \`entity_id\` int(10) unsigned NOT NULL,
  \`delta\` int(10) unsigned NOT NULL,
  \`field_seizoen_periode_value\` varchar(32),
  \`field_seizoen_periode_value2\` varchar(32)
);
CREATE TABLE \`field_data_field_seizoen_reeks\` (
  \`entity_type\` varchar(128) NOT NULL,
  \`bundle\` varchar(128) NOT NULL,
  \`deleted\` tinyint(4) NOT NULL,
  \`entity_id\` int(10) unsigned NOT NULL,
  \`delta\` int(10) unsigned NOT NULL,
  \`field_seizoen_reeks_value\` varchar(255)
);
CREATE TABLE \`field_data_field_seizoen_ploegen\` (
  \`entity_type\` varchar(128) NOT NULL,
  \`bundle\` varchar(128) NOT NULL,
  \`deleted\` tinyint(4) NOT NULL,
  \`entity_id\` int(10) unsigned NOT NULL,
  \`revision_id\` int(10) unsigned DEFAULT NULL,
  \`language\` varchar(32) NOT NULL,
  \`delta\` int(10) unsigned NOT NULL,
  \`field_seizoen_ploegen_nid\` int(10) unsigned
);
CREATE TABLE \`field_data_field_seizoen_klassement_url\` (
  \`entity_type\` varchar(128) NOT NULL,
  \`bundle\` varchar(128) NOT NULL,
  \`deleted\` tinyint(4) NOT NULL,
  \`entity_id\` int(10) unsigned NOT NULL,
  \`delta\` int(10) unsigned NOT NULL,
  \`field_seizoen_klassement_url_value\` varchar(255)
);
CREATE TABLE \`field_data_field_ploeg_website\` (
  \`entity_type\` varchar(128) NOT NULL,
  \`bundle\` varchar(128) NOT NULL,
  \`deleted\` tinyint(4) NOT NULL,
  \`entity_id\` int(10) unsigned NOT NULL,
  \`delta\` int(10) unsigned NOT NULL,
  \`field_ploeg_website_url\` varchar(255)
);
CREATE TABLE \`field_data_field_wedstrijd_datum\` (
  \`entity_type\` varchar(128) NOT NULL,
  \`bundle\` varchar(128) NOT NULL,
  \`deleted\` tinyint(4) NOT NULL,
  \`entity_id\` int(10) unsigned NOT NULL,
  \`delta\` int(10) unsigned NOT NULL,
  \`field_wedstrijd_datum_value\` varchar(32)
);
CREATE TABLE \`field_data_field_wedstrijd_doelpunten_thuis\` (
  \`entity_type\` varchar(128) NOT NULL,
  \`bundle\` varchar(128) NOT NULL,
  \`deleted\` tinyint(4) NOT NULL,
  \`entity_id\` int(10) unsigned NOT NULL,
  \`delta\` int(10) unsigned NOT NULL,
  \`field_wedstrijd_doelpunten_thuis_value\` int(11)
);
CREATE TABLE \`field_data_field_wedstrijd_doelpunten_bezoe\` (
  \`entity_type\` varchar(128) NOT NULL,
  \`bundle\` varchar(128) NOT NULL,
  \`deleted\` tinyint(4) NOT NULL,
  \`entity_id\` int(10) unsigned NOT NULL,
  \`delta\` int(10) unsigned NOT NULL,
  \`field_wedstrijd_doelpunten_bezoe_value\` int(11)
);
CREATE TABLE \`field_data_field_wedstrijd_uitgesteld\` (
  \`entity_type\` varchar(128) NOT NULL,
  \`bundle\` varchar(128) NOT NULL,
  \`deleted\` tinyint(4) NOT NULL,
  \`entity_id\` int(10) unsigned NOT NULL,
  \`delta\` int(10) unsigned NOT NULL,
  \`field_wedstrijd_uitgesteld_value\` int(11)
);
CREATE TABLE \`field_data_field_wedstrijd_forfait\` (
  \`entity_type\` varchar(128) NOT NULL,
  \`bundle\` varchar(128) NOT NULL,
  \`deleted\` tinyint(4) NOT NULL,
  \`entity_id\` int(10) unsigned NOT NULL,
  \`delta\` int(10) unsigned NOT NULL,
  \`field_wedstrijd_forfait_value\` int(11)
);
CREATE TABLE \`field_data_field_wedstrijd_seizoen\` (
  \`entity_type\` varchar(128) NOT NULL,
  \`bundle\` varchar(128) NOT NULL,
  \`deleted\` tinyint(4) NOT NULL,
  \`entity_id\` int(10) unsigned NOT NULL,
  \`delta\` int(10) unsigned NOT NULL,
  \`field_wedstrijd_seizoen_nid\` int(10) unsigned
);
CREATE TABLE \`field_data_field_wedstrijd_liga\` (
  \`entity_type\` varchar(128) NOT NULL,
  \`bundle\` varchar(128) NOT NULL,
  \`deleted\` tinyint(4) NOT NULL,
  \`entity_id\` int(10) unsigned NOT NULL,
  \`delta\` int(10) unsigned NOT NULL,
  \`field_wedstrijd_liga_nid\` int(10) unsigned
);
CREATE TABLE \`field_data_field_wedstrijd_thuisploeg\` (
  \`entity_type\` varchar(128) NOT NULL,
  \`bundle\` varchar(128) NOT NULL,
  \`deleted\` tinyint(4) NOT NULL,
  \`entity_id\` int(10) unsigned NOT NULL,
  \`delta\` int(10) unsigned NOT NULL,
  \`field_wedstrijd_thuisploeg_nid\` int(10) unsigned
);
CREATE TABLE \`field_data_field_wedstrijd_bezoekers\` (
  \`entity_type\` varchar(128) NOT NULL,
  \`bundle\` varchar(128) NOT NULL,
  \`deleted\` tinyint(4) NOT NULL,
  \`entity_id\` int(10) unsigned NOT NULL,
  \`delta\` int(10) unsigned NOT NULL,
  \`field_wedstrijd_bezoekers_nid\` int(10) unsigned
);
CREATE TABLE \`field_data_field_wedstrijd_zaal\` (
  \`entity_type\` varchar(128) NOT NULL,
  \`bundle\` varchar(128) NOT NULL,
  \`deleted\` tinyint(4) NOT NULL,
  \`entity_id\` int(10) unsigned NOT NULL,
  \`delta\` int(10) unsigned NOT NULL,
  \`field_wedstrijd_zaal_nid\` int(10) unsigned
);
CREATE TABLE \`field_data_body\` (
  \`entity_type\` varchar(128) NOT NULL,
  \`bundle\` varchar(128) NOT NULL,
  \`deleted\` tinyint(4) NOT NULL,
  \`entity_id\` int(10) unsigned NOT NULL,
  \`delta\` int(10) unsigned NOT NULL,
  \`language\` varchar(32) NOT NULL,
  \`body_value\` longtext,
  \`body_format\` varchar(255)
);
CREATE TABLE \`field_data_field_voorbeschouwing_wedstrijd\` (
  \`entity_type\` varchar(128) NOT NULL,
  \`bundle\` varchar(128) NOT NULL,
  \`deleted\` tinyint(4) NOT NULL,
  \`entity_id\` int(10) unsigned NOT NULL,
  \`delta\` int(10) unsigned NOT NULL,
  \`field_voorbeschouwing_wedstrijd_nid\` int(10) unsigned
);
CREATE TABLE \`field_data_field_wedstrijdverslag_wedstrijd\` (
  \`entity_type\` varchar(128) NOT NULL,
  \`bundle\` varchar(128) NOT NULL,
  \`deleted\` tinyint(4) NOT NULL,
  \`entity_id\` int(10) unsigned NOT NULL,
  \`delta\` int(10) unsigned NOT NULL,
  \`field_wedstrijdverslag_wedstrijd_nid\` int(10) unsigned
);
CREATE TABLE \`field_data_field_artikel_image\` (
  \`entity_type\` varchar(128) NOT NULL,
  \`bundle\` varchar(128) NOT NULL,
  \`deleted\` tinyint(4) NOT NULL,
  \`entity_id\` int(10) unsigned NOT NULL,
  \`delta\` int(10) unsigned NOT NULL,
  \`field_artikel_image_fid\` int(10) unsigned
);
CREATE TABLE \`field_data_field_blikvanger\` (
  \`entity_type\` varchar(128) NOT NULL,
  \`bundle\` varchar(128) NOT NULL,
  \`deleted\` tinyint(4) NOT NULL,
  \`entity_id\` int(10) unsigned NOT NULL,
  \`delta\` int(10) unsigned NOT NULL,
  \`field_blikvanger_nid\` int(10) unsigned
);
INSERT INTO \`role\` VALUES (1, 'speler'), (2, 'verslaggever'), (3, 'supporter');
INSERT INTO \`users\` VALUES
  (0, '', '', 0, 0),
  (5001, 'Synthetic Player', 'player@example.invalid', 1, 1700000000),
  (5002, 'Synthetic Supporter', 'supporter@example.invalid', 1, 1700000000);
INSERT INTO \`users_roles\` VALUES (5001, 1), (5001, 2), (5002, 3);
INSERT INTO \`field_data_field_gebruiker_reserve\` VALUES ('user', 'user', 0, 5001, 0, 0);
INSERT INTO \`node\` VALUES
  (6001, 6001, 'liga', 'Eerste Afdeling', 5001, 1, 1700000000, 1700000000),
  (6002, 6002, 'zaal', 'Sporthal Centrum', 5001, 1, 1700000000, 1700000000),
  (6003, 6003, 'ploeg', 'ZVC Goldgetters', 5001, 1, 1700000000, 1700000000),
  (6004, 6004, 'ploeg', 'FC Tegenstander', 5001, 1, 1700000000, 1700000000),
  (6005, 6005, 'seizoen', '2025-2026', 5001, 1, 1700000000, 1700000000),
  (6006, 6006, 'wedstrijd', 'Goldgetters - Tegenstander', 5001, 1, 1700000000, 1700000000),
  (6007, 6007, 'voorbeschouwing', 'Match Preview', 5001, 1, 1700000000, 1700000000),
  (6008, 6008, 'wedstrijdverslag', 'Match Report', 5001, 1, 1700000000, 1700000000),
  (6009, 6009, 'article', 'Season Launch', 5001, 1, 1700000000, 1700000000),
  (6010, 6010, 'blikvanger', 'Banner', 5001, 1, 1700000000, 1700000000);
INSERT INTO \`field_data_field_liga_type\` VALUES ('node', 'liga', 0, 6001, 0, 'Competitie');
INSERT INTO \`field_data_field_zaal_adres\` VALUES ('node', 'zaal', 0, 6002, 0, 'Sportlaan 1');
INSERT INTO \`field_data_field_seizoen_periode\` VALUES ('node', 'seizoen', 0, 6005, 0, '2025-07-01 00:00:00', '2026-06-30 00:00:00');
INSERT INTO \`field_data_field_seizoen_reeks\` VALUES ('node', 'seizoen', 0, 6005, 0, 'Reeks A');
INSERT INTO \`field_data_field_seizoen_ploegen\` VALUES
  ('node', 'seizoen', 0, 6005, 6005, 'und', 0, 6003),
  ('node', 'seizoen', 0, 6005, 6005, 'und', 1, 6004);
INSERT INTO \`field_data_field_wedstrijd_datum\` VALUES ('node', 'wedstrijd', 0, 6006, 0, '2025-10-15 19:00:00');
INSERT INTO \`field_data_field_wedstrijd_doelpunten_thuis\` VALUES ('node', 'wedstrijd', 0, 6006, 0, 4);
INSERT INTO \`field_data_field_wedstrijd_doelpunten_bezoe\` VALUES ('node', 'wedstrijd', 0, 6006, 0, 2);
INSERT INTO \`field_data_field_wedstrijd_seizoen\` VALUES ('node', 'wedstrijd', 0, 6006, 0, 6005);
INSERT INTO \`field_data_field_wedstrijd_liga\` VALUES ('node', 'wedstrijd', 0, 6006, 0, 6001);
INSERT INTO \`field_data_field_wedstrijd_thuisploeg\` VALUES ('node', 'wedstrijd', 0, 6006, 0, 6003);
INSERT INTO \`field_data_field_wedstrijd_bezoekers\` VALUES ('node', 'wedstrijd', 0, 6006, 0, 6004);
INSERT INTO \`field_data_field_wedstrijd_zaal\` VALUES ('node', 'wedstrijd', 0, 6006, 0, 6002);
INSERT INTO \`field_data_body\` VALUES
  ('node', 'voorbeschouwing', 0, 6007, 0, 'und', '<p>Preview text</p>', 'filtered_html'),
  ('node', 'wedstrijdverslag', 0, 6008, 0, 'und', '<p>Report text</p>', 'filtered_html'),
  ('node', 'article', 0, 6009, 0, 'und', '<p>News text</p>', 'filtered_html');
INSERT INTO \`field_data_field_voorbeschouwing_wedstrijd\` VALUES ('node', 'voorbeschouwing', 0, 6007, 0, 6006);
INSERT INTO \`field_data_field_wedstrijdverslag_wedstrijd\` VALUES ('node', 'wedstrijdverslag', 0, 6008, 0, 6006);
INSERT INTO \`field_data_field_artikel_image\` VALUES ('node', 'article', 0, 6009, 0, 701);
INSERT INTO \`field_data_field_blikvanger\` VALUES
  ('node', 'wedstrijdverslag', 0, 6008, 0, 6010),
  ('node', 'article', 0, 6009, 0, 6010);
`;

const EXPECTED_CREATED_COUNT = 11;

describe('Cross-entity sanitized SQL-to-Payload regression suite', () => {
  beforeAll(async () => {
    vi.stubEnv('DATABASE_URI', `file:${join(directory, 'cross-entity.db')}`);
    vi.stubEnv('PAYLOAD_SECRET', 'test-secret-cross-entity-migration');
    vi.stubEnv('PAYLOAD_IMPORT_TRANSACTIONS', 'true');
    execFileSync('npm', ['run', 'migrate'], {
      env: process.env,
      stdio: 'pipe',
    });
    vi.stubEnv('PAYLOAD_MIGRATING', 'true');
    const { default: config } = await import('../../payload.config');
    payload = await getPayload({ config: await config });
  }, 120_000);

  afterAll(async () => {
    if (payload) {
      await payload.destroy();
    }
    vi.unstubAllEnvs();
    rmSync(directory, { recursive: true, force: true });
  });

  it('extracts, verifies, dry-runs, applies, reconciles idempotently, and detects missing records across all supported collections', async () => {
    const sqlPath = join(directory, 'unified.sql');
    writeFileSync(sqlPath, UNIFIED_SQL);
    const refDir = join(directory, 'refs');
    const outDir = join(directory, 'extracted');
    mkdirSync(outDir, { mode: 0o700 });
    chmodSync(outDir, 0o700);

    execFileSync('python3', [
      join(
        process.cwd(),
        'scripts/migration/extract_drupal_reference_entities.py',
      ),
      '--sql',
      sqlPath,
      '--output-dir',
      refDir,
      '--report',
      join(directory, 'refs-report.json'),
    ]);
    execFileSync('python3', [
      join(process.cwd(), 'scripts/migration/extract_drupal_users.py'),
      '--sql',
      sqlPath,
      '--output',
      join(outDir, 'users.json'),
      '--report',
      join(outDir, 'users-report.json'),
    ]);
    execFileSync('python3', [
      join(process.cwd(), 'scripts/migration/extract_drupal_user_players.py'),
      '--sql',
      sqlPath,
      '--output',
      join(outDir, 'players.json'),
      '--report',
      join(outDir, 'players-report.json'),
    ]);
    execFileSync('python3', [
      join(process.cwd(), 'scripts/migration/extract_drupal_matches.py'),
      '--sql',
      sqlPath,
      '--output',
      join(outDir, 'matches.json'),
      '--report',
      join(outDir, 'matches-report.json'),
    ]);
    execFileSync('python3', [
      join(process.cwd(), 'scripts/migration/extract_drupal_previews.py'),
      '--sql',
      sqlPath,
      '--output',
      join(outDir, 'previews.json'),
      '--report',
      join(outDir, 'previews-report.json'),
    ]);
    execFileSync('python3', [
      join(process.cwd(), 'scripts/migration/extract_drupal_reports.py'),
      '--sql',
      sqlPath,
      '--output',
      join(outDir, 'reports.json'),
      '--report',
      join(outDir, 'reports-report.json'),
    ]);
    execFileSync('python3', [
      join(process.cwd(), 'scripts/migration/extract_drupal_news.py'),
      '--sql',
      sqlPath,
      '--output',
      join(outDir, 'news.json'),
      '--report',
      join(outDir, 'news-report.json'),
    ]);

    const collections = [
      { name: 'leagues', path: join(refDir, 'leagues.json') },
      { name: 'venues', path: join(refDir, 'venues.json') },
      { name: 'teams', path: join(refDir, 'teams.json') },
      { name: 'seasons', path: join(refDir, 'seasons.json') },
      { name: 'drupal-users', path: join(outDir, 'users.json') },
      { name: 'drupal-user-players', path: join(outDir, 'players.json') },
      { name: 'matches', path: join(outDir, 'matches.json') },
      { name: 'previews', path: join(outDir, 'previews.json') },
      { name: 'reports', path: join(outDir, 'reports.json') },
      { name: 'news', path: join(outDir, 'news.json') },
    ];
    const artifacts = collections.map((entry) => {
      const content = readFileSync(entry.path);
      return {
        path: entry.path,
        size: content.length,
        sha256: createHash('sha256').update(content).digest('hex'),
      };
    });
    const manifestPath = join(directory, 'manifest.json');
    const configPath = join(directory, 'import-config.json');
    const manifest = JSON.stringify({
      ['schema_version']: 1,
      ['exported_at']: '2026-01-01T00:00:00Z',
      artifacts,
    });
    writeFileSync(manifestPath, manifest);
    writeFileSync(
      configPath,
      JSON.stringify({
        ['schema_version']: 1,
        environment: 'local',
        ['manifest_id']: `sha256:${createHash('sha256').update(manifest).digest('hex')}`,
        ['manifest_path']: manifestPath,
        collections,
      }),
    );

    const loaded = await loadPayloadInput(configPath);
    expect(loaded.records).toHaveLength(EXPECTED_CREATED_COUNT);

    const dry = await runPayloadRecords(payload, {
      ...loaded,
      dryRun: true,
    });
    expect(dry.summary.creates).toBe(EXPECTED_CREATED_COUNT);
    expect(dry.summary.errors).toBe(0);
    expect(dry.summary.unresolvedReferences).toBe(0);
    expect(
      (
        await payload.count({
          collection: 'source-records',
          overrideAccess: true,
        })
      ).totalDocs,
    ).toBe(0);

    const applied = await runPayloadRecords(payload, {
      ...loaded,
      dryRun: false,
    });
    expect(applied.summary.creates).toBe(EXPECTED_CREATED_COUNT);
    expect(applied.summary.linkedPlayers).toBe(1);
    expect(applied.summary.errors).toBe(0);

    const rerun = await runPayloadRecords(payload, {
      ...loaded,
      dryRun: false,
    });
    expect(rerun.summary.unchanged).toBe(EXPECTED_CREATED_COUNT);
    expect(rerun.summary.creates).toBe(0);
    expect(rerun.summary.updates).toBe(0);
    expect(rerun.summary.errors).toBe(0);

    const missingCheck = await runPayloadRecords(payload, {
      ...loaded,
      dryRun: true,
      detectMissing: true,
      records: loaded.records.filter((record) => record.sourceId !== '6004'),
    });
    expect(missingCheck.summary.missingFromSource).toContainEqual(
      expect.objectContaining({
        sourceType: 'team',
        sourceId: '6004',
        targetCollection: 'teams',
      }),
    );
    expect(
      (await payload.count({ collection: 'teams', overrideAccess: true }))
        .totalDocs,
    ).toBe(2);
  }, 60_000);
});
