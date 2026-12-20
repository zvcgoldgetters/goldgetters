// @vitest-environment node
/* eslint-disable @typescript-eslint/naming-convention -- Fixtures use the external Drupal projection and media plan formats. */
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { getPayload } from 'payload';
import sharp from 'sharp';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { findPublicTeamRoster } from '../../features/team/data';
import { TeamRoster } from '../../features/team/team-roster';
import { loadPayloadInput } from './payload-input';
import { runPayloadRecords } from './payload-run';
import { linkPlayerPhoto } from './payload-adapter';

const repositoryRoot = fileURLToPath(new URL('../../', import.meta.url));
const directory = mkdtempSync(
  join(tmpdir(), 'goldgetters-player-profile-e2e-'),
);
const TEST_TIMEOUT_MS = 120_000;
const FIRST_USER_UID = 14;
const RESERVE_PLAYER_UID = 15;
const MISSING_USER_UID = 154;
const PLAYER_PHOTO_FID = 42;
const RACE_RELEASE_DELAY_MS = 5_500;
const RESERVE_PHOTO_FID = 43;
const UNPLANNED_PHOTO_FID = 44;
const MISSING_PHOTO_FID = 99;

type MediaImportReport = {
  dryRun: boolean;
  media: {
    createdMedia: number;
    reusedMedia: number;
    createdFileMappings: number;
    existingFileMappings: number;
  };
  playerPhotos: {
    linked: number;
    unchanged: number;
    preserved: number;
    unresolved: { uid: number; fid: number }[];
  };
};

function runMediaCli(args: string[]): MediaImportReport {
  const output = execFileSync(process.execPath, args, {
    cwd: repositoryRoot,
    env: process.env,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  const start = output.lastIndexOf('\n{\n');
  return JSON.parse(
    start === -1 ? output : output.slice(start + 1),
  ) as MediaImportReport;
}

function mediaCliFailure(args: string[]): {
  stderr: string;
  status: number | null;
} {
  try {
    execFileSync(process.execPath, args, {
      cwd: repositoryRoot,
      env: process.env,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    return { stderr: '', status: 0 };
  } catch (error) {
    const failure = error as { stderr?: string; status?: number | null };
    return {
      stderr: String(failure.stderr ?? error),
      status: failure.status ?? null,
    };
  }
}

function mediaCliResult(args: string[]) {
  const result = spawnSync(process.execPath, args, {
    cwd: repositoryRoot,
    env: process.env,
    encoding: 'utf8',
  });
  const start = result.stdout.lastIndexOf('\n{\n');
  const report = JSON.parse(
    start < 0 ? result.stdout : result.stdout.slice(start + 1),
  ) as MediaImportReport;
  return { status: result.status, report };
}

function runEditorProcess(playerId: number | string, onReady: () => void) {
  return new Promise<{ code: number | null; output: string }>(
    (resolve, reject) => {
      const child = spawn(
        process.execPath,
        [
          '--import',
          'tsx',
          join(
            repositoryRoot,
            'scripts/migration/player-photo-editor-process.ts',
          ),
          String(playerId),
        ],
        {
          cwd: repositoryRoot,
          env: process.env,
          stdio: ['ignore', 'pipe', 'pipe'],
        },
      );
      // eslint-disable-next-line functional/no-let -- Child process output arrives in chunks.
      let output = '';
      // eslint-disable-next-line functional/no-let -- Capture diagnostics until process close.
      let errorOutput = '';
      // eslint-disable-next-line functional/no-let -- The readiness marker is one-shot.
      let ready = false;
      child.stdout.setEncoding('utf8').on('data', (chunk: string) => {
        output += chunk;
        if (!ready && output.includes('READY\n')) {
          const readyIndex = output.indexOf('READY\n');
          ready = true;
          output = output.slice(readyIndex + 'READY\n'.length);
          onReady();
        }
        if (ready && output.startsWith('READY\n')) {
          output = output.slice('READY\n'.length);
        }
      });
      child.stderr.setEncoding('utf8').on('data', (chunk: string) => {
        errorOutput += chunk;
      });
      child.once('error', reject);
      child.once('close', (code) => {
        resolve({ code, output: output || errorOutput });
      });
    },
  );
}

function parseEditorOutput(output: string): {
  error?: string;
  ok: boolean;
  photo?: unknown;
} {
  const resultLine = output
    .split(/\r?\n/)
    .find((line) => line.startsWith('RESULT:'))
    ?.slice('RESULT:'.length);
  if (!resultLine) {
    throw new Error(`Editor process returned no JSON result: ${output}`);
  }
  return JSON.parse(resultLine) as {
    error?: string;
    ok: boolean;
    photo?: unknown;
  };
}

function photoIdOf(player: unknown): unknown {
  if (typeof player !== 'object' || player === null || !('photo' in player)) {
    return undefined;
  }
  const photo = (player as { photo?: unknown }).photo;
  if (typeof photo === 'object' && photo !== null && 'id' in photo) {
    return (photo as { id?: unknown }).id;
  }
  return photo;
}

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
      if (!bram) {
        throw new Error('Expected imported player');
      }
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
      const bytes = await sharp({
        create: { width: 64, height: 64, channels: 3, background: '#aabbcc' },
      })
        .png()
        .toBuffer();
      const image = await payload.create({
        collection: 'media',
        data: { alt: 'Photo' },
        file: {
          name: 'player-photo.png',
          mimetype: 'image/png',
          data: bytes,
          size: bytes.length,
        },
        overrideAccess: true,
      });
      await payload.create({
        collection: 'source-records',
        data: {
          sourceType: 'file',
          sourceId: String(PLAYER_PHOTO_FID),
          targetCollection: 'media',
          targetId: String(image.id),
        },
        overrideAccess: true,
      });
      const pdfAlt = 'Shared club document';
      const pdf = await payload.create({
        collection: 'media',
        data: { alt: pdfAlt },
        file: {
          name: 'club-document.pdf',
          mimetype: 'application/pdf',
          data: Buffer.from(
            '%PDF-1.4\n1 0 obj\n<<>>\nendobj\nxref\n0 1\n0000000000 65535 f\ntrailer\n<<>>\nstartxref\n0\n%%EOF',
          ),
          size: Buffer.byteLength(
            '%PDF-1.4\n1 0 obj\n<<>>\nendobj\nxref\n0 1\n0000000000 65535 f\ntrailer\n<<>>\nstartxref\n0\n%%EOF',
          ),
        },
        overrideAccess: true,
      });
      const pdfFid = 145;
      await payload.create({
        collection: 'source-records',
        data: {
          sourceType: 'file',
          sourceId: String(pdfFid),
          targetCollection: 'media',
          targetId: String(pdf.id),
        },
        overrideAccess: true,
      });
      const missingMediaFid = 146;
      const missingMediaId = 987654321;
      await payload.create({
        collection: 'source-records',
        data: {
          sourceType: 'file',
          sourceId: String(missingMediaFid),
          targetCollection: 'media',
          targetId: String(missingMediaId),
        },
        overrideAccess: true,
      });
      const expectUnresolvedPhoto = async (
        fid: number,
        isDryRun: boolean,
        expectedPhoto: number | null = null,
      ) => {
        expect(
          await linkPlayerPhoto(payload, FIRST_USER_UID, fid, isDryRun),
        ).toBe('unresolved');
        expect(
          (
            await payload.findByID({
              collection: 'players',
              id: bram.id,
              depth: 0,
              overrideAccess: true,
            })
          ).photo,
        ).toBe(expectedPhoto);
      };
      await expectUnresolvedPhoto(missingMediaFid, true);
      await expectUnresolvedPhoto(missingMediaFid, false);
      // The competing request runs in a child process so a failed Payload
      // transaction is closed before the retry starts in a fresh process.
      const originalUpdate = payload.update.bind(payload);
      // eslint-disable-next-line functional/no-let -- Promise latches expose one-shot callbacks.
      let resumeImport!: () => void;
      // eslint-disable-next-line functional/no-let -- Promise latches expose one-shot callbacks.
      let importerPaused!: () => void;
      const paused = new Promise<void>((resolve) => {
        importerPaused = resolve;
      });
      const resume = new Promise<void>((resolve) => {
        resumeImport = resolve;
      });
      const updateSpy = vi
        .spyOn(payload, 'update')
        .mockImplementation(async (args) => {
          if (
            args.collection === 'players' &&
            'photo' in args.data &&
            typeof args.data.photo === 'number' &&
            args.data.photo === image.id
          ) {
            importerPaused();
            await resume;
          }
          return originalUpdate(args);
        });
      const importing = linkPlayerPhoto(
        payload,
        FIRST_USER_UID,
        PLAYER_PHOTO_FID,
        false,
      );
      try {
        await Promise.race([
          paused,
          importing.then((result) => {
            throw new Error(`Importer completed before pause: ${result}`);
          }),
          new Promise<never>((_, reject) =>
            setTimeout(
              () =>
                reject(new Error('Importer did not pause within 10 seconds')),
              10000,
            ),
          ),
        ]);
        const editorRequest = runEditorProcess(bram.id, () => {
          setTimeout(resumeImport, RACE_RELEASE_DELAY_MS);
        });
        const conflict = await editorRequest;
        expect(await importing).toBe('linked');
        expect(conflict.code).toBe(0);
        const conflictResult = parseEditorOutput(conflict.output);
        expect(conflictResult.ok).toBe(false);
        expect(conflictResult.error).toContain('SQLITE_BUSY');
        // The failed request has exited and closed its Payload connection. A
        // fresh editor request retries the same intent after the importer ends.
        const retry = await runEditorProcess(bram.id, () => undefined);
        expect(retry.code).toBe(0);
        expect(parseEditorOutput(retry.output)).toMatchObject({
          ok: true,
          photo: null,
        });
        const cleared = await payload.findByID({
          collection: 'players',
          id: bram.id,
          depth: 0,
          overrideAccess: true,
        });
        expect(cleared.photo).toBeNull();

        expect(
          await linkPlayerPhoto(
            payload,
            FIRST_USER_UID,
            PLAYER_PHOTO_FID,
            false,
          ),
        ).toBe('linked');
        const relinked = await payload.findByID({
          collection: 'players',
          id: bram.id,
          depth: 0,
          overrideAccess: true,
        });
        expect(relinked.photo).toBe(image.id);
      } finally {
        resumeImport();
        updateSpy.mockRestore();
      }
      await expectUnresolvedPhoto(pdfFid, true, image.id);
      await expectUnresolvedPhoto(pdfFid, false, image.id);
      expect(
        (
          await payload.findByID({
            collection: 'media',
            id: pdf.id,
            depth: 0,
            overrideAccess: true,
          })
        ).alt,
      ).toBe(pdfAlt);
      expect(
        await linkPlayerPhoto(
          payload,
          FIRST_USER_UID,
          MISSING_PHOTO_FID,
          false,
        ),
      ).toBe('unresolved');
      expect(
        await linkPlayerPhoto(
          payload,
          MISSING_USER_UID,
          PLAYER_PHOTO_FID,
          false,
        ),
      ).toBe('unresolved');
      await expect(
        linkPlayerPhoto(payload, FIRST_USER_UID, MISSING_PHOTO_FID, false, 1),
      ).rejects.toThrow('Simulated media IDs are restricted to dry runs');
      await payload.update({
        collection: 'players',
        id: bram.id,
        data: { photo: null },
        overrideAccess: true,
      });
      expect(
        await linkPlayerPhoto(payload, FIRST_USER_UID, PLAYER_PHOTO_FID, true),
      ).toBe('linked');
      expect(
        (
          await payload.findByID({
            collection: 'players',
            id: bram.id,
            depth: 0,
            overrideAccess: true,
          })
        ).photo,
      ).toBeNull();
      expect(
        await linkPlayerPhoto(payload, FIRST_USER_UID, PLAYER_PHOTO_FID, false),
      ).toBe('linked');
      expect(
        await linkPlayerPhoto(payload, FIRST_USER_UID, PLAYER_PHOTO_FID, false),
      ).toBe('unchanged');
      const manual = await payload.create({
        collection: 'media',
        data: { alt: 'Manual' },
        file: {
          name: 'manual-photo.png',
          mimetype: 'image/png',
          data: bytes,
          size: bytes.length,
        },
        overrideAccess: true,
      });
      await payload.update({
        collection: 'players',
        id: bram.id,
        data: { photo: manual.id },
        overrideAccess: true,
      });
      expect(
        await linkPlayerPhoto(payload, FIRST_USER_UID, PLAYER_PHOTO_FID, false),
      ).toBe('preserved');
      expect(
        (
          await payload.findByID({
            collection: 'players',
            id: bram.id,
            depth: 0,
            overrideAccess: true,
          })
        ).photo,
      ).toBe(manual.id);

      // Exercise the real media CLI, including repeat runs and source mapping.
      const archive = join(directory, 'photos.tar.gz');
      const planPath = join(directory, 'photo-plan.json');
      const photoProjection = join(directory, 'photo-players.json');
      writeFileSync(join(directory, 'reserve.png'), bytes);
      execFileSync('tar', ['-czf', archive, '-C', directory, 'reserve.png']);
      const plan = {
        schema_version: 1,
        archive_sha256: createHash('sha256')
          .update(readFileSync(archive))
          .digest('hex'),
        objects: [
          {
            source_scheme: 'public',
            mime: 'image/png',
            sha256: createHash('sha256').update(bytes).digest('hex'),
            sources: [
              {
                fid: RESERVE_PHOTO_FID,
                archive_path: 'reserve.png',
                references: [
                  {
                    table: 'users',
                    column: 'picture',
                    entity_id: RESERVE_PLAYER_UID,
                  },
                ],
              },
            ],
          },
        ],
        issues: [],
        dangling_file_references: [],
      };
      writeFileSync(planPath, JSON.stringify(plan));
      writeFileSync(
        photoProjection,
        JSON.stringify([
          {
            uid: RESERVE_PLAYER_UID,
            player_status: 'reserve',
            legacy_picture_fid: RESERVE_PHOTO_FID,
          },
        ]),
      );
      const cli = [
        '--import',
        'tsx',
        join(repositoryRoot, 'scripts/migration/import-drupal-media.ts'),
        '--plan',
        planPath,
        '--archive',
        archive,
        '--players',
        photoProjection,
        '--env',
        'local',
      ];
      const reserve = savedPlayers.docs.find(
        (doc) => doc.name === 'Rik Reserve',
      );
      if (!reserve) {
        throw new Error('Expected reserve player');
      }
      const mediaBeforeDryRun = await payload.count({
        collection: 'media',
        overrideAccess: true,
      });
      const dryRun = runMediaCli(cli);
      expect(dryRun.dryRun).toBe(true);
      expect(dryRun.playerPhotos).toEqual({
        linked: 1,
        unchanged: 0,
        preserved: 0,
        unresolved: [],
      });
      // Dry-run summaries count planned creations without writing them.
      expect(dryRun.media).toMatchObject({
        createdMedia: 1,
        createdFileMappings: 1,
      });
      expect(
        await payload.count({ collection: 'media', overrideAccess: true }),
      ).toEqual(mediaBeforeDryRun);
      expect(
        (
          await payload.findByID({
            collection: 'players',
            id: reserve.id,
            depth: 0,
            overrideAccess: true,
          })
        ).photo,
      ).toBeNull();

      const firstApply = runMediaCli([...cli, 'apply']);
      expect(firstApply.dryRun).toBe(false);
      expect(firstApply.playerPhotos).toEqual({
        linked: 1,
        unchanged: 0,
        preserved: 0,
        unresolved: [],
      });
      expect(firstApply.media).toMatchObject({
        createdMedia: 1,
        createdFileMappings: 1,
      });
      const missingPlayerUid = 987654;
      const unresolvedProjection = join(directory, 'unresolved-player.json');
      writeFileSync(
        unresolvedProjection,
        JSON.stringify([
          {
            uid: missingPlayerUid,
            player_status: 'reserve',
            legacy_picture_fid: RESERVE_PHOTO_FID,
          },
        ]),
      );
      const unresolvedArgs = cli.map((arg) =>
        arg === photoProjection ? unresolvedProjection : arg,
      );
      const unresolvedRun = mediaCliResult([...unresolvedArgs, 'apply']);
      expect(unresolvedRun.status).toBe(1);
      expect(unresolvedRun.report.dryRun).toBe(false);
      expect(unresolvedRun.report.playerPhotos.unresolved).toContainEqual({
        uid: missingPlayerUid,
        fid: RESERVE_PHOTO_FID,
      });
      const linked = await payload.findByID({
        collection: 'players',
        id: reserve.id,
        depth: 0,
        overrideAccess: true,
      });
      const linkedPhotoId = photoIdOf(linked);
      if (typeof linkedPhotoId !== 'number') {
        throw new Error('Expected linked media ID');
      }
      const mediaMappings = await payload.find({
        collection: 'source-records',
        where: {
          and: [
            { sourceType: { equals: 'file' } },
            { sourceId: { equals: String(RESERVE_PHOTO_FID) } },
          ],
        },
        limit: 2,
        depth: 0,
        overrideAccess: true,
      });
      expect(mediaMappings.docs).toHaveLength(1);
      expect(mediaMappings.docs[0]).toMatchObject({
        targetCollection: 'media',
        targetId: String(linkedPhotoId),
      });
      const linkedMedia = await payload.findByID({
        collection: 'media',
        id: linkedPhotoId,
        depth: 0,
        overrideAccess: true,
      });
      expect(linkedMedia.alt ?? '').toBe('');
      expect(typeof linkedMedia.filename).toBe('string');

      // Filename equality does not prove that the description is importer-owned.
      const seededFilename = linkedMedia.filename ?? '';
      await payload.update({
        collection: 'media',
        id: linkedPhotoId,
        data: { alt: seededFilename },
        overrideAccess: true,
      });
      const repeat = runMediaCli([...cli, 'apply']);
      expect(repeat.playerPhotos).toEqual({
        linked: 0,
        unchanged: 1,
        preserved: 0,
        unresolved: [],
      });
      expect(repeat.media).toMatchObject({
        createdMedia: 0,
        existingFileMappings: 1,
      });
      expect(
        (
          await payload.findByID({
            collection: 'players',
            id: reserve.id,
            depth: 0,
            overrideAccess: true,
          })
        ).photo,
      ).toEqual(linkedPhotoId);
      expect(
        (
          await payload.findByID({
            collection: 'media',
            id: linkedPhotoId,
            depth: 0,
            overrideAccess: true,
          })
        ).alt,
      ).toBe(seededFilename);
      const filenameRoster = await findPublicTeamRoster(payload);
      const filenameReserve = filenameRoster.reservePlayers.find(
        (player) => player.id === reserve.id,
      );
      expect(filenameReserve?.name).toBe('Rik Reserve');
      expect(filenameReserve?.photo).not.toBeNull();
      expect(filenameReserve?.photo?.alt).toBe('Rik Reserve');
      const filenameRosterMarkup = renderToStaticMarkup(
        createElement(TeamRoster, { roster: filenameRoster }),
      );
      expect(filenameRosterMarkup).toMatch(/<img\b[^>]*alt="Rik Reserve"/);

      const editorialAlt = 'Editorial reserve portrait';
      await payload.update({
        collection: 'media',
        id: linkedPhotoId,
        data: { alt: editorialAlt },
        overrideAccess: true,
      });
      const editorialRepeat = runMediaCli([...cli, 'apply']);
      expect(editorialRepeat.playerPhotos).toEqual({
        linked: 0,
        unchanged: 1,
        preserved: 0,
        unresolved: [],
      });
      expect(
        (
          await payload.findByID({
            collection: 'media',
            id: linkedPhotoId,
            depth: 0,
            overrideAccess: true,
          })
        ).alt,
      ).toBe(editorialAlt);
      const editorialRoster = await findPublicTeamRoster(payload);
      const editorialReserve = editorialRoster.reservePlayers.find(
        (player) => player.id === reserve.id,
      );
      expect(editorialReserve?.name).toBe('Rik Reserve');
      expect(editorialReserve?.photo).not.toBeNull();
      expect(editorialReserve?.photo?.alt).toBe('Rik Reserve');
      const editorialRosterMarkup = renderToStaticMarkup(
        createElement(TeamRoster, { roster: editorialRoster }),
      );
      expect(editorialRosterMarkup).toMatch(/<img\b[^>]*alt="Rik Reserve"/);

      // A repeat import relinks an editor-cleared photo.
      await payload.update({
        collection: 'players',
        id: reserve.id,
        data: { photo: null },
        overrideAccess: true,
      });
      const afterEditorClear = runMediaCli([...cli, 'apply']);
      expect(afterEditorClear.playerPhotos).toEqual({
        linked: 1,
        unchanged: 0,
        preserved: 0,
        unresolved: [],
      });
      expect(
        (
          await payload.findByID({
            collection: 'players',
            id: reserve.id,
            depth: 0,
            overrideAccess: true,
          })
        ).photo,
      ).toBe(linkedPhotoId);

      await payload.update({
        collection: 'players',
        id: reserve.id,
        data: { photo: manual.id },
        overrideAccess: true,
      });
      const manualSelection = runMediaCli([...cli, 'apply']);
      expect(manualSelection.playerPhotos).toEqual({
        linked: 0,
        unchanged: 0,
        preserved: 1,
        unresolved: [],
      });
      expect(
        (
          await payload.findByID({
            collection: 'players',
            id: reserve.id,
            depth: 0,
            overrideAccess: true,
          })
        ).photo,
      ).toBe(manual.id);
      expect(
        (
          await payload.findByID({
            collection: 'media',
            id: image.id,
            depth: 0,
            overrideAccess: true,
          })
        ).alt,
      ).toBe('Photo');

      const missingPlanPath = join(directory, 'missing-photo-plan.json');
      writeFileSync(
        missingPlanPath,
        JSON.stringify({
          ...plan,
          dangling_file_references: [
            {
              fid: UNPLANNED_PHOTO_FID,
              table: 'users',
              column: 'picture',
              entity_id: RESERVE_PLAYER_UID,
            },
          ],
        }),
      );
      const missingPlanCli = cli.map((arg) =>
        arg === planPath ? missingPlanPath : arg,
      );
      const missingPlanFailure = mediaCliFailure([...missingPlanCli, 'apply']);
      expect(missingPlanFailure.status).not.toBe(0);
      expect(missingPlanFailure.stderr).toContain(
        'Media plan has unresolved issues or dangling references',
      );
      expect(
        (
          await payload.findByID({
            collection: 'players',
            id: reserve.id,
            depth: 0,
            overrideAccess: true,
          })
        ).photo,
      ).toBe(manual.id);
    },
    TEST_TIMEOUT_MS,
  );
});
