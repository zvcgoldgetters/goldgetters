/* eslint-disable @typescript-eslint/naming-convention -- Fixtures use the external manifest format. */
// @vitest-environment node
import { execFileSync, spawnSync } from 'node:child_process';
import {
  mkdtempSync,
  rmSync,
  writeFileSync,
  readFileSync,
  mkdirSync,
  readdirSync,
  existsSync,
  statSync,
} from 'node:fs';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { getPayload } from 'payload';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { applyPayloadRecord } from './payload-adapter';
import {
  importClubSettings,
  loadClubSettingsInput,
  parseProjection,
} from './club-settings-import';

const dir = mkdtempSync(join(tmpdir(), 'club-settings-test-'));
// eslint-disable-next-line functional/no-let
let payload: Awaited<ReturnType<typeof getPayload>>;
beforeAll(async () => {
  vi.stubEnv('DATABASE_URI', `file:${join(dir, 'payload.db')}`);
  vi.stubEnv('PAYLOAD_SECRET', 'test-secret');
  vi.stubEnv('PAYLOAD_IMPORT_TRANSACTIONS', 'true');
  execFileSync('npm', ['run', 'migrate'], { env: process.env, stdio: 'pipe' });
  vi.stubEnv('PAYLOAD_MIGRATING', 'true');
  const { default: config } = await import('../../payload.config');
  payload = await getPayload({ config: await config });
}, 120_000);
afterAll(async () => {
  if (payload) {
    await payload.destroy();
  }
  vi.unstubAllEnvs();
  rmSync(dir, { recursive: true, force: true });
});
it('validates a checksum-verified projection and refuses unreviewed changes', async () => {
  const projection = JSON.stringify({ data: { clubName: 'Synthetic club' } });
  const path = join(dir, 'projection.json');
  const manifestPath = join(dir, 'manifest.json');
  const configPath = join(dir, 'config.json');
  writeFileSync(path, projection);
  const manifest = JSON.stringify({
    schema_version: 1,
    exported_at: '2026-01-01T00:00:00Z',
    artifacts: [
      {
        path,
        size: Buffer.byteLength(projection),
        sha256: createHash('sha256').update(projection).digest('hex'),
      },
    ],
  });
  writeFileSync(manifestPath, manifest);
  writeFileSync(
    configPath,
    JSON.stringify({
      schema_version: 1,
      environment: 'staging',
      manifest_path: manifestPath,
      manifest_id: `sha256:${createHash('sha256').update(manifest).digest('hex')}`,
      projection_path: path,
    }),
  );
  expect(
    (await loadClubSettingsInput(configPath)).projection.data.clubName,
  ).toBe('Synthetic club');
  writeFileSync(path, '{}');
  await expect(loadClubSettingsInput(configPath)).rejects.toThrow(
    'Invalid or unreadable',
  );
  expect(() => parseProjection({ data: { currentTeam: 1 } })).toThrow();
  expect(() =>
    parseProjection({
      references: {
        currentTeam: { source_type: 'team', source_id: '1', extra: 'x' },
      },
    }),
  ).toThrow();
});
it('rolls back dry runs, preserves omitted fields, rejects missing mappings and reconciles repeats', async () => {
  await payload.updateGlobal({
    slug: 'club-settings',
    data: { clubName: 'Before', timezone: 'Europe/Brussels' },
  });
  await applyPayloadRecord(
    payload,
    {
      collection: 'teams',
      sourceType: 'team',
      sourceId: '42',
      data: { name: 'Synthetic team' },
    },
    'test',
    false,
  );
  const reviewed = parseProjection({
    data: { clubName: 'After' },
    references: { currentTeam: { source_type: 'team', source_id: '42' } },
  });
  expect((await importClubSettings(payload, reviewed, true)).action).toBe(
    'update',
  );
  expect(
    (await payload.findGlobal({ slug: 'club-settings', depth: 0 })).clubName,
  ).toBe('Before');
  await expect(
    importClubSettings(
      payload,
      parseProjection({
        data: { clubName: 'Wrong' },
        references: {
          currentTeam: { source_type: 'team', source_id: 'missing' },
        },
      }),
      false,
    ),
  ).rejects.toThrow();
  expect(
    (await payload.findGlobal({ slug: 'club-settings', depth: 0 })).clubName,
  ).toBe('Before');
  expect((await importClubSettings(payload, reviewed, false)).action).toBe(
    'update',
  );
  const current = await payload.findGlobal({ slug: 'club-settings', depth: 0 });
  expect(current.clubName).toBe('After');
  expect(current.timezone).toBe('Europe/Brussels');
  expect(current.currentTeam).toBeTruthy();
  expect((await importClubSettings(payload, reviewed, false)).action).toBe(
    'unchanged',
  );
}, 30_000);

it('fails if the adapter suppresses a commit failure', async () => {
  const commit = vi
    .spyOn(payload.db, 'commitTransaction')
    .mockImplementation(async (id) => {
      await payload.db.rollbackTransaction(id);
    });
  try {
    await expect(
      importClubSettings(
        payload,
        parseProjection({ data: { clubName: 'Uncommitted' } }),
        false,
      ),
    ).rejects.toThrow('Commit verification failed');
    expect(
      (await payload.findGlobal({ slug: 'club-settings', depth: 0 })).clubName,
    ).not.toBe('Uncommitted');
  } finally {
    commit.mockRestore();
  }
});

it('preflights database drop and independently approved target, and keeps startup failures private', () => {
  const content = JSON.stringify({ data: { clubName: 'Synthetic' } });
  const source = join(dir, 'cli-projection.json');
  const manifestPath = join(dir, 'cli-manifest.json');
  const configPath = join(dir, 'cli-config.json');
  const auditDir = join(dir, 'cli-audits');
  mkdirSync(auditDir);
  const target = `file:${join(dir, 'private-sentinel', 'unavailable.db')}`;
  const digest = createHash('sha256').update(target).digest('hex');
  const manifest = JSON.stringify({
    schema_version: 1,
    exported_at: '2026-01-01T00:00:00Z',
    artifacts: [
      {
        path: source,
        size: Buffer.byteLength(content),
        sha256: createHash('sha256').update(content).digest('hex'),
      },
    ],
  });
  writeFileSync(source, content);
  writeFileSync(manifestPath, manifest);
  const config = {
    schema_version: 1,
    environment: 'staging',
    manifest_path: manifestPath,
    manifest_id: `sha256:${createHash('sha256').update(manifest).digest('hex')}`,
    projection_path: source,
    target_sha256: digest,
  };
  const run = (extra: Record<string, string>, apply = false) => {
    writeFileSync(configPath, JSON.stringify(config));
    const result = spawnSync(
      'npx',
      [
        'payload',
        'run',
        'scripts/migration/import-club-settings.ts',
        configPath,
        ...(apply ? ['apply'] : []),
      ],
      {
        encoding: 'utf8',
        env: {
          ...process.env,
          NODE_ENV: 'test',
          DATABASE_URI: target,
          PAYLOAD_MIGRATING: 'true',
          PAYLOAD_IMPORT_TRANSACTIONS: 'true',
          CLUB_SETTINGS_AUDIT_DIR: auditDir,
          CLUB_SETTINGS_APPROVED_ENVIRONMENT: 'staging',
          CLUB_SETTINGS_APPROVED_TARGET_SHA256: digest,
          ...extra,
        },
      },
    );
    const files = readdirSync(auditDir);
    expect(files).toHaveLength(1);
    const reportPath = join(auditDir, files[0]);
    const audit = JSON.parse(readFileSync(reportPath, 'utf8')) as {
      status: string;
      manifestId: string;
      sourceTimestamp: string;
      startedAt: string;
      finishedAt: string;
      errors: string[];
      unresolvedFields: string[];
      dryRun: boolean;
      counts: { seen: number; updates: number; unchanged: number };
    };
    rmSync(reportPath);
    expect(result.status).not.toBe(0);
    expect(result.stdout + result.stderr).not.toContain('private-sentinel');
    expect(result.stdout + result.stderr).not.toContain('Synthetic');
    expect(audit.status).toBe('failed');
    expect(audit.counts.seen).toBe(0);
    expect(audit.manifestId).toBe(config.manifest_id);
    expect(audit.sourceTimestamp).toBe('2026-01-01T00:00:00Z');
    expect(audit.startedAt).toBeTruthy();
    expect(audit.finishedAt).toBeTruthy();
    return audit;
  };
  expect(run({ PAYLOAD_DROP_DATABASE: 'true' }).errors).toEqual([
    'input_or_preflight_failure',
  ]);
  expect(
    run(
      {
        CLUB_SETTINGS_APPROVED_TARGET_SHA256: 'mismatch',
        PAYLOAD_DROP_DATABASE: 'false',
      },
      true,
    ).errors,
  ).toEqual(['input_or_preflight_failure']);
  expect(
    run({ PAYLOAD_DROP_DATABASE: 'false', NODE_ENV: 'production' }).errors,
  ).toEqual(['input_or_preflight_failure']);
  expect(
    run(
      {
        PAYLOAD_DROP_DATABASE: 'false',
        CLUB_SETTINGS_APPROVED_ENVIRONMENT: 'local',
      },
      true,
    ).errors,
  ).toEqual(['input_or_preflight_failure']);
  expect(run({ PAYLOAD_DROP_DATABASE: 'false' }).errors).toEqual([
    'initialization_failure',
  ]);
}, 90_000);

it('keeps the existing database intact on drop refusal and records unresolved and successful runs', async () => {
  const source = join(dir, 'reviewed.json');
  const manifestPath = join(dir, 'reviewed-manifest.json');
  const configPath = join(dir, 'reviewed-config.json');
  const auditDir = join(dir, 'reviewed-audits');
  mkdirSync(auditDir);
  const target = `file:${join(dir, 'payload.db')}`;
  const digest = createHash('sha256').update(target).digest('hex');
  const execute = (projection: unknown, drop: string, apply = false) => {
    const bytes = JSON.stringify(projection);
    const manifest = JSON.stringify({
      schema_version: 1,
      exported_at: '2026-01-01T00:00:00Z',
      artifacts: [
        {
          path: source,
          size: Buffer.byteLength(bytes),
          sha256: createHash('sha256').update(bytes).digest('hex'),
        },
      ],
    });
    writeFileSync(source, bytes);
    writeFileSync(manifestPath, manifest);
    writeFileSync(
      configPath,
      JSON.stringify({
        schema_version: 1,
        environment: 'local',
        manifest_path: manifestPath,
        manifest_id: `sha256:${createHash('sha256').update(manifest).digest('hex')}`,
        projection_path: source,
        target_sha256: digest,
      }),
    );
    const child = spawnSync(
      'npx',
      [
        'payload',
        'run',
        'scripts/migration/import-club-settings.ts',
        configPath,
        ...(apply ? ['apply'] : []),
      ],
      {
        encoding: 'utf8',
        env: {
          ...process.env,
          NODE_ENV: 'test',
          DATABASE_URI: target,
          PAYLOAD_DROP_DATABASE: drop,
          PAYLOAD_MIGRATING: 'true',
          PAYLOAD_IMPORT_TRANSACTIONS: 'true',
          CLUB_SETTINGS_AUDIT_DIR: auditDir,
          CLUB_SETTINGS_APPROVED_ENVIRONMENT: 'local',
          CLUB_SETTINGS_APPROVED_TARGET_SHA256: digest,
        },
      },
    );
    const files = readdirSync(auditDir);
    expect(files).toHaveLength(1);
    const reportPath = join(auditDir, files[0]);
    const audit = JSON.parse(readFileSync(reportPath, 'utf8')) as {
      status: string;
      manifestId: string;
      sourceTimestamp: string;
      startedAt: string;
      finishedAt: string;
      errors: string[];
      unresolvedFields: string[];
      dryRun: boolean;
      counts: { seen: number; updates: number; unchanged: number };
    };
    rmSync(reportPath);
    return { child, audit };
  };
  const original = await payload.findGlobal({
    slug: 'club-settings',
    depth: 0,
  });
  const denied = execute({ data: { clubName: 'No' } }, 'true');
  expect(denied.child.status).not.toBe(0);
  expect(
    (await payload.findGlobal({ slug: 'club-settings', depth: 0 })).clubName,
  ).toBe(original.clubName);
  const missing = execute(
    {
      references: {
        currentTeam: { source_type: 'team', source_id: 'missing-private' },
      },
    },
    'false',
    true,
  );
  expect(missing.child.status).not.toBe(0);
  expect(missing.audit.errors).toEqual(['unresolved_reference']);
  expect(missing.audit.unresolvedFields).toEqual(['currentTeam']);
  expect(JSON.stringify(missing.audit)).not.toContain('missing-private');
  const dry = execute({ data: { clubName: 'Synthetic audit' } }, 'false');
  expect(dry.child.status).toBe(0);
  expect(dry.audit.status).toBe('completed');
  expect(dry.audit.dryRun).toBe(true);
  expect(dry.audit.counts.updates).toBe(1);
  expect(
    (await payload.findGlobal({ slug: 'club-settings', depth: 0 })).clubName,
  ).toBe(original.clubName);
  const applied = execute(
    { data: { clubName: 'Synthetic audit' } },
    'false',
    true,
  );
  expect(applied.child.status).toBe(0);
  expect(applied.audit.counts.updates).toBe(1);
  const repeated = execute(
    { data: { clubName: 'Synthetic audit' } },
    'false',
    true,
  );
  expect(repeated.child.status).toBe(0);
  expect(repeated.audit.counts.unchanged).toBe(1);
}, 90_000);

it('audits malformed and tampered inputs before database startup and distinguishes audit failures', () => {
  const auditDir = join(dir, 'input-audits');
  mkdirSync(auditDir);
  const configPath = join(dir, 'input-config.json');
  const manifestPath = join(dir, 'input-manifest.json');
  const source = join(dir, 'input-projection.json');
  const absentDatabase = join(dir, 'sensitive-db-never-opened.db');
  const projection = JSON.stringify({ data: { clubName: 'private-sentinel' } });
  const validManifest = JSON.stringify({
    schema_version: 1,
    exported_at: '2026-01-01T00:00:00Z',
    artifacts: [
      {
        path: source,
        size: Buffer.byteLength(projection),
        sha256: createHash('sha256').update(projection).digest('hex'),
      },
    ],
  });
  const config = {
    schema_version: 1,
    environment: 'local',
    manifest_path: manifestPath,
    manifest_id: `sha256:${createHash('sha256').update(validManifest).digest('hex')}`,
    projection_path: source,
    report_path: '/untrusted/ignored-path',
  };
  writeFileSync(source, projection);
  writeFileSync(manifestPath, validManifest);
  const invoke = (auditDirectory = auditDir, apply = false) =>
    spawnSync(
      'npx',
      [
        'payload',
        'run',
        'scripts/migration/import-club-settings.ts',
        configPath,
        ...(apply ? ['apply'] : []),
      ],
      {
        encoding: 'utf8',
        env: {
          ...process.env,
          NODE_ENV: 'test',
          DATABASE_URI: `file:${absentDatabase}`,
          CLUB_SETTINGS_AUDIT_DIR: auditDirectory,
        },
      },
    );
  const check = (apply = false) => {
    const child = invoke(auditDir, apply);
    expect(child.status).not.toBe(0);
    expect(child.stdout + child.stderr).not.toContain('private-sentinel');
    expect(child.stdout + child.stderr).not.toContain(dir);
    expect(child.stderr).toContain('private audit recorded');
    expect(existsSync(absentDatabase)).toBe(false);
    const files = readdirSync(auditDir);
    expect(files).toHaveLength(1);
    const path = join(auditDir, files[0]);
    expect(statSync(path).mode % 0o1000).toBe(0o600);
    const audit = JSON.parse(readFileSync(path, 'utf8')) as {
      runId: string;
      status: string;
      startedAt: string;
      finishedAt: string;
      dryRun: boolean;
      errors: string[];
      manifestId: unknown;
      sourceTimestamp: unknown;
      environment: unknown;
    };
    expect(files[0]).toBe(`club-settings-${audit.runId}.json`);
    expect(audit.status).toBe('failed');
    expect(audit.startedAt).toBeTruthy();
    expect(audit.finishedAt).toBeTruthy();
    expect(audit.dryRun).toBe(!apply);
    expect(audit.errors).toEqual(['input_or_preflight_failure']);
    expect(audit.manifestId).toBeNull();
    expect(audit.sourceTimestamp).toBeNull();
    expect(audit.environment).toBeNull();
    expect(JSON.stringify(audit)).not.toContain('private-sentinel');
    rmSync(path);
  };
  writeFileSync(configPath, '{invalid private-sentinel');
  check();
  writeFileSync(
    configPath,
    JSON.stringify({ ...config, manifest_id: 'sha256:incorrect' }),
  );
  check(true);
  writeFileSync(configPath, JSON.stringify(config));
  writeFileSync(source, JSON.stringify({ data: { clubName: 'tampered' } }));
  check();
  writeFileSync(manifestPath, '{malformed');
  writeFileSync(
    configPath,
    JSON.stringify({
      ...config,
      manifest_id: `sha256:${createHash('sha256').update('{malformed').digest('hex')}`,
    }),
  );
  check();
  const malformedProjection = '{invalid projection';
  writeFileSync(source, malformedProjection);
  const projectionManifest = JSON.stringify({
    schema_version: 1,
    exported_at: '2026-01-01T00:00:00Z',
    artifacts: [
      {
        path: source,
        size: Buffer.byteLength(malformedProjection),
        sha256: createHash('sha256').update(malformedProjection).digest('hex'),
      },
    ],
  });
  writeFileSync(manifestPath, projectionManifest);
  writeFileSync(
    configPath,
    JSON.stringify({
      ...config,
      manifest_id: `sha256:${createHash('sha256').update(projectionManifest).digest('hex')}`,
    }),
  );
  check();
  const malformedArgs = spawnSync(
    'npx',
    ['payload', 'run', 'scripts/migration/import-club-settings.ts'],
    {
      encoding: 'utf8',
      env: {
        ...process.env,
        NODE_ENV: 'test',
        DATABASE_URI: `file:${absentDatabase}`,
        CLUB_SETTINGS_AUDIT_DIR: auditDir,
      },
    },
  );
  expect(malformedArgs.status).not.toBe(0);
  const invalidFiles = readdirSync(auditDir);
  expect(invalidFiles).toHaveLength(1);
  const invalidPath = join(auditDir, invalidFiles[0]);
  const invalidAudit = JSON.parse(readFileSync(invalidPath, 'utf8')) as {
    dryRun: boolean | null;
  };
  expect(invalidAudit.dryRun).toBeNull();
  rmSync(invalidPath);
  const unavailable = invoke(join(dir, 'missing-private-audit-directory'));
  expect(unavailable.status).not.toBe(0);
  expect(unavailable.stderr).toContain('private audit could not be recorded');
  expect(unavailable.stderr).not.toContain('private audit recorded');
  expect(existsSync(absentDatabase)).toBe(false);
  expect(readdirSync(auditDir)).toHaveLength(0);
}, 90_000);

it('loads the fictional example through its manifest and dry-runs it against synthetic mappings', async () => {
  const projectionPath = join(
    process.cwd(),
    'scripts/migration/examples/club-settings.example.json',
  );
  const bytes = readFileSync(projectionPath);
  const manifestPath = join(dir, 'example-manifest.json');
  const configPath = join(dir, 'example-config.json');
  const manifest = JSON.stringify({
    schema_version: 1,
    exported_at: '2026-01-01T00:00:00Z',
    artifacts: [
      {
        path: projectionPath,
        size: bytes.length,
        sha256: createHash('sha256').update(bytes).digest('hex'),
      },
    ],
  });
  writeFileSync(manifestPath, manifest);
  writeFileSync(
    configPath,
    JSON.stringify({
      schema_version: 1,
      environment: 'local',
      manifest_path: manifestPath,
      manifest_id: `sha256:${createHash('sha256').update(manifest).digest('hex')}`,
      projection_path: projectionPath,
    }),
  );
  const records = [
    { collection: 'teams', sourceType: 'team', sourceId: '901' },
    { collection: 'seasons', sourceType: 'season', sourceId: '902' },
    { collection: 'leagues', sourceType: 'league', sourceId: '903' },
    { collection: 'venues', sourceType: 'venue', sourceId: '904' },
  ] as const;
  // Import one record at a time to avoid overlapping SQLite transactions.
  // eslint-disable-next-line functional/no-loop-statements
  for (const record of records) {
    await applyPayloadRecord(
      payload,
      { ...record, data: { name: `Fictional ${record.collection}` } },
      'example-test',
      false,
    );
  }
  const before = await payload.findGlobal({ slug: 'club-settings', depth: 0 });
  const input = await loadClubSettingsInput(configPath);
  expect(
    (await importClubSettings(payload, input.projection, true)).action,
  ).toBe('update');
  const after = await payload.findGlobal({ slug: 'club-settings', depth: 0 });
  expect(after).toEqual(before);
}, 30_000);
