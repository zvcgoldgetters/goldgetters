// @vitest-environment node
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { getPayload } from 'payload';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { down as rollbackBookingDate } from '../../migrations/20261213_083215_20261213_nullable_booking_date';
import { down as rollbackImportRuns } from '../../migrations/20261205_220038_import_runs_generated';
import { applyPayloadRecord, type ImportRecord } from './payload-adapter';
import { runPayloadRecords } from './payload-run';
import { loadPayloadInput } from './payload-input';

const directory = mkdtempSync(join(tmpdir(), 'goldgetters-import-'));
// Assigned after the temporary database is migrated.
// eslint-disable-next-line functional/no-let
let payload: Awaited<ReturnType<typeof getPayload>>;

describe('Payload importer adapter', () => {
  beforeAll(async () => {
    vi.stubEnv('DATABASE_URI', `file:${join(directory, 'payload.db')}`);
    vi.stubEnv('PAYLOAD_SECRET', 'test-secret');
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

  it('creates a mapping atomically and updates the same target on repeat', async () => {
    const record = {
      sourceType: 'team',
      sourceId: '1',
      collection: 'teams',
      data: { name: 'First' },
    } as const;
    expect(
      (await applyPayloadRecord(payload, record, 'run-1', true)).action,
    ).toBe('create');
    expect((await payload.count({ collection: 'teams' })).totalDocs).toBe(0);
    expect(
      (await applyPayloadRecord(payload, record, 'run-1', false)).action,
    ).toBe('create');
    expect(
      (await applyPayloadRecord(payload, record, 'run-2', false)).action,
    ).toBe('unchanged');
    expect(
      (
        await applyPayloadRecord(
          payload,
          { ...record, data: { name: 'Updated' } },
          'run-2',
          false,
        )
      ).action,
    ).toBe('update');
    expect((await payload.count({ collection: 'teams' })).totalDocs).toBe(1);
    expect(
      (await payload.count({ collection: 'source-records' })).totalDocs,
    ).toBe(1);
  }, 30_000);

  it('leaves target and mapping untouched when a reference is missing', async () => {
    const result = await applyPayloadRecord(
      payload,
      {
        sourceType: 'team',
        sourceId: '2',
        collection: 'teams',
        data: { name: 'Unresolved' },
        references: [
          {
            field: 'league',
            sourceType: 'league',
            sourceId: 'missing',
            targetCollection: 'leagues',
          },
        ],
      },
      'run-3',
      false,
    );
    expect(result.action).toBe('skipped');
    expect(result.unresolved).toHaveLength(1);
    expect((await payload.count({ collection: 'teams' })).totalDocs).toBe(1);
    expect(
      (await payload.count({ collection: 'source-records' })).totalDocs,
    ).toBe(1);
  }, 30_000);

  it('rolls back a newly created target when saving its mapping fails', async () => {
    await expect(
      applyPayloadRecord(
        payload,
        {
          sourceType: '',
          sourceId: '3',
          collection: 'teams',
          data: { name: 'Rollback' },
        },
        'run-4',
        false,
      ),
    ).rejects.toThrow();
    expect((await payload.count({ collection: 'teams' })).totalDocs).toBe(1);
    expect(
      (await payload.count({ collection: 'source-records' })).totalDocs,
    ).toBe(1);
  }, 30_000);

  it('rolls back target and mapping if transactional run progress fails', async () => {
    await expect(
      applyPayloadRecord(
        payload,
        {
          sourceType: 'team',
          sourceId: 'audit-failure',
          collection: 'teams',
          data: { name: 'Audit failure' },
        },
        'run-audit',
        false,
        undefined,
        () => Promise.reject(new Error('audit write failed')),
      ),
    ).rejects.toThrow('audit write failed');
    const targets = await payload.find({
      collection: 'teams',
      where: { name: { equals: 'Audit failure' } },
    });
    const maps = await payload.find({
      collection: 'source-records',
      where: { sourceId: { equals: 'audit-failure' } },
    });
    expect(targets.totalDocs).toBe(0);
    expect(maps.totalDocs).toBe(0);
  }, 30_000);

  it('does not report success when the adapter silently rolls a commit back', async () => {
    const rollback = payload.db.rollbackTransaction.bind(payload.db);
    const spy = vi
      .spyOn(payload.db, 'commitTransaction')
      .mockImplementationOnce(rollback);
    try {
      await expect(
        applyPayloadRecord(
          payload,
          {
            sourceType: 'team',
            sourceId: 'commit-failure',
            collection: 'teams',
            data: { name: 'Commit failure' },
          },
          'run-commit-failure',
          false,
        ),
      ).rejects.toThrow('Could not verify committed source mapping');
    } finally {
      spy.mockRestore();
    }
    expect(
      (
        await payload.find({
          collection: 'teams',
          where: { name: { equals: 'Commit failure' } },
        })
      ).totalDocs,
    ).toBe(0);
  }, 30_000);

  it('resolves a relationship using the saved source mapping', async () => {
    await applyPayloadRecord(
      payload,
      {
        sourceType: 'league',
        sourceId: '4',
        collection: 'leagues',
        data: { name: 'League' },
      },
      'run-5',
      false,
    );
    await applyPayloadRecord(
      payload,
      {
        sourceType: 'team',
        sourceId: '5',
        collection: 'teams',
        data: { name: 'Linked' },
        references: [
          {
            field: 'league',
            sourceType: 'league',
            sourceId: '4',
            targetCollection: 'leagues',
          },
        ],
      },
      'run-5',
      false,
    );
    const teams = await payload.find({
      collection: 'teams',
      where: { name: { equals: 'Linked' } },
      depth: 1,
    });
    expect(teams.docs[0]?.league).toMatchObject({ name: 'League' });
  }, 30_000);

  it('reports a mapping whose relationship target was deleted as unresolved', async () => {
    await applyPayloadRecord(
      payload,
      {
        sourceType: 'league',
        sourceId: 'stale',
        collection: 'leagues',
        data: { name: 'Deleted league' },
      },
      'run-stale',
      false,
    );
    const mapping = await payload.find({
      collection: 'source-records',
      where: { sourceId: { equals: 'stale' } },
    });
    const firstMapping = mapping.docs[0] as { targetId?: string } | undefined;
    const targetId = firstMapping?.targetId;
    if (!targetId) {
      throw new Error('Missing fixture mapping');
    }
    await payload.delete({ collection: 'leagues', id: targetId });
    const result = await applyPayloadRecord(
      payload,
      {
        sourceType: 'team',
        sourceId: 'stale-team',
        collection: 'teams',
        data: { name: 'Stale reference' },
        references: [
          {
            field: 'league',
            sourceType: 'league',
            sourceId: 'stale',
            targetCollection: 'leagues',
          },
        ],
      },
      'run-stale',
      false,
    );
    expect(result.action).toBe('skipped');
    expect(result.unresolved).toHaveLength(1);
  }, 30_000);

  it('persists dry-run and failure status without storing source data', async () => {
    const result = await runPayloadRecords(payload, {
      manifestId: 'fixture',
      sourceTimestamp: '2026-01-01T00:00:00Z',
      environment: 'local',
      dryRun: true,
      records: [
        {
          sourceType: 'team',
          sourceId: '6',
          collection: 'teams',
          data: { name: 'Private fixture' },
        },
      ],
    });
    const runs = await payload.find({
      collection: 'import-runs',
      where: { runId: { equals: result.runId } },
    });
    expect(runs.docs[0]?.status).toBe('completed');
    expect(JSON.stringify(runs.docs[0])).not.toContain('Private fixture');
    await expect(
      payload.find({ collection: 'import-runs', overrideAccess: false }),
    ).rejects.toThrow();
    await expect(
      runPayloadRecords(payload, {
        manifestId: 'fixture',
        sourceTimestamp: '2026-01-01T00:00:00Z',
        environment: 'local',
        dryRun: false,
        records: [
          {
            sourceType: '',
            sourceId: '7',
            collection: 'teams',
            data: { name: 'Failed fixture' },
          },
        ],
      }),
    ).rejects.toThrow();
    const failed = await payload.find({
      collection: 'import-runs',
      where: { status: { equals: 'failed' } },
    });
    expect(failed.totalDocs).toBe(1);
    const db = (payload.db as unknown as { drizzle: unknown }).drizzle;
    await expect(
      rollbackImportRuns({ db: db as never, payload, req: {} as never }),
    ).rejects.toThrow('Cannot remove import run history');
    expect(
      (await payload.count({ collection: 'import-runs' })).totalDocs,
    ).toBeGreaterThan(0);
  }, 30_000);

  it('plans references to records created earlier in the same dry run', async () => {
    const result = await runPayloadRecords(payload, {
      manifestId: 'fixture',
      sourceTimestamp: '2026-01-01T00:00:00Z',
      environment: 'local',
      dryRun: true,
      records: [
        {
          sourceType: 'league',
          sourceId: 'planned',
          collection: 'leagues',
          data: { name: 'Planned league' },
        },
        {
          sourceType: 'team',
          sourceId: 'planned',
          collection: 'teams',
          data: { name: 'Planned team' },
          references: [
            {
              field: 'league',
              sourceType: 'league',
              sourceId: 'planned',
              targetCollection: 'leagues',
            },
          ],
        },
      ],
    });
    expect(result.summary.creates).toBe(2);
    expect(result.summary.byCollection['leagues']).toMatchObject({
      seen: 1,
      creates: 1,
    });
    expect(result.summary.byCollection['teams']).toMatchObject({
      seen: 1,
      creates: 1,
    });
    expect(result.summary.unresolvedReferences).toBe(0);
    expect(
      (
        await payload.find({
          collection: 'leagues',
          where: { name: { equals: 'Planned league' } },
        })
      ).totalDocs,
    ).toBe(0);
  }, 30_000);

  it('validates a dry run through Payload and rolls back earlier simulated records', async () => {
    await expect(
      runPayloadRecords(payload, {
        manifestId: 'invalid-fixture',
        sourceTimestamp: '2026-01-01T00:00:00Z',
        environment: 'local',
        dryRun: true,
        records: [
          {
            sourceType: 'team',
            sourceId: 'dry-first',
            collection: 'teams',
            data: { name: 'Dry first' },
          },
          {
            sourceType: 'team',
            sourceId: 'dry-invalid',
            collection: 'teams',
            data: { name: 'Invalid', contactEmail: 'not-an-email' },
          },
        ],
      }),
    ).rejects.toThrow();
    const targets = await payload.find({
      collection: 'teams',
      where: { name: { equals: 'Dry first' } },
    });
    const runs = await payload.find({
      collection: 'import-runs',
      where: { manifestId: { equals: 'invalid-fixture' } },
    });
    expect(targets.totalDocs).toBe(0);
    expect(runs.docs[0]?.status).toBe('failed');
  }, 30_000);
  it('plans, imports and repeats players using their team source mapping', async () => {
    const records = [
      {
        sourceType: 'team',
        sourceId: 'player-team',
        collection: 'teams',
        data: { name: 'Player team' },
      },
      {
        sourceType: 'player',
        sourceId: 'player-1',
        collection: 'players',
        data: { name: 'Private player', status: 'active', shirtNumber: 12 },
        references: [
          {
            field: 'team',
            sourceType: 'team',
            sourceId: 'player-team',
            targetCollection: 'teams',
          },
        ],
      },
    ] as const;
    const options = {
      manifestId: 'player-fixture',
      sourceTimestamp: '2026-01-01T00:00:00Z',
      environment: 'local',
      records: [
        { ...records[0] },
        { ...records[1], references: [...records[1].references] },
      ],
    };
    const dry = await runPayloadRecords(payload, { ...options, dryRun: true });
    expect(dry.summary.creates).toBe(2);
    expect(
      (
        await payload.find({
          collection: 'players',
          where: { name: { equals: 'Private player' } },
        })
      ).totalDocs,
    ).toBe(0);
    const report = await payload.find({
      collection: 'import-runs',
      where: { runId: { equals: dry.runId } },
    });
    expect(JSON.stringify(report.docs)).not.toContain('Private player');
    expect(
      (await runPayloadRecords(payload, { ...options, dryRun: false })).summary
        .creates,
    ).toBe(2);
    expect(
      (await runPayloadRecords(payload, { ...options, dryRun: false })).summary
        .unchanged,
    ).toBe(2);
    const players = await payload.find({
      collection: 'players',
      where: { name: { equals: 'Private player' } },
      depth: 1,
    });
    expect(players.totalDocs).toBe(1);
    expect(players.docs[0]).not.toHaveProperty('team');
    const playerId = players.docs[0]?.id;
    if (!playerId) {
      throw new Error('Missing fixture player');
    }
    const player = { ...records[1], references: [...records[1].references] };
    const applyPlayer = (record: ImportRecord) =>
      runPayloadRecords(payload, {
        ...options,
        dryRun: false,
        records: [record],
      });
    const omitted = { ...player, references: [] };
    expect((await applyPlayer(omitted)).summary.unchanged).toBe(1);
    expect(
      await payload.findByID({
        collection: 'players',
        id: playerId,
        depth: 1,
      }),
    ).not.toHaveProperty('team');
    expect(
      (await applyPlayer({ ...omitted, data: { ...omitted.data, team: null } }))
        .summary.updates,
    ).toBe(0);
    expect(
      await payload.findByID({
        collection: 'players',
        id: playerId,
        depth: 1,
      }),
    ).not.toHaveProperty('team');
    await applyPayloadRecord(
      payload,
      {
        sourceType: 'team',
        sourceId: 'player-team-2',
        collection: 'teams',
        data: { name: 'Other team' },
      },
      'team-reassignment',
      false,
    );
    const reassigned = {
      ...player,
      references: [{ ...player.references[0], sourceId: 'player-team-2' }],
    };
    expect((await applyPlayer(reassigned)).summary.unchanged).toBe(1);
    expect(
      await payload.findByID({
        collection: 'players',
        id: playerId,
        depth: 1,
      }),
    ).not.toHaveProperty('team');
    const legacyManifestPath = join(directory, 'legacy-player-manifest.json');
    const legacyPlayersPath = join(directory, 'legacy-players.json');
    const legacyConfigPath = join(directory, 'legacy-player-config.json');
    const legacyPlayersBytes = Buffer.from(
      JSON.stringify([
        {
          ['source_type']: 'player',
          ['source_id']: 'legacy-player-1',
          data: { name: 'Legacy player', status: 'active', shirtNumber: 7 },
          references: [
            {
              field: 'team',
              ['source_type']: 'team',
              ['source_id']: 'player-team',
              ['target_collection']: 'teams',
            },
          ],
        },
      ]),
    );
    writeFileSync(legacyPlayersPath, legacyPlayersBytes);
    const legacyManifestBytes = Buffer.from(
      JSON.stringify({
        ['schema_version']: 1,
        ['exported_at']: '2026-01-01T00:00:00Z',
        artifacts: [
          {
            path: legacyPlayersPath,
            size: legacyPlayersBytes.length,
            sha256: createHash('sha256')
              .update(legacyPlayersBytes)
              .digest('hex'),
          },
        ],
      }),
    );
    writeFileSync(legacyManifestPath, legacyManifestBytes);
    const legacyManifestId = `sha256:${createHash('sha256').update(legacyManifestBytes).digest('hex')}`;
    writeFileSync(
      legacyConfigPath,
      JSON.stringify({
        ['schema_version']: 1,
        environment: 'local',
        ['manifest_id']: legacyManifestId,
        ['manifest_path']: legacyManifestPath,
        collections: [{ name: 'players', path: legacyPlayersPath }],
      }),
    );
    const legacyInput = await loadPayloadInput(legacyConfigPath);
    expect(legacyInput.records[0]?.references).toEqual([]);
    expect(legacyInput.ignoredReferences).toEqual([
      {
        collection: 'players',
        sourceType: 'player',
        sourceId: 'legacy-player-1',
        field: 'team',
        targetCollection: 'teams',
        referenceSourceType: 'team',
        referenceSourceId: 'player-team',
      },
    ]);
  }, 30_000);
  it('imports a reviewed Drupal user projection and reuses the UID mapping', async () => {
    // Remove only fixtures created by the preceding player test in this disposable database.
    await payload.delete({
      collection: 'source-records',
      where: { sourceId: { equals: 'player-1' } },
    });
    await payload.delete({
      collection: 'players',
      where: { name: { equals: 'Private player' } },
    });

    const path = join(directory, 'synthetic-users.json');
    const manifestPath = join(directory, 'synthetic-manifest.json');
    const configPath = join(directory, 'synthetic-config.json');
    const load = async (rows: object[]) => {
      const content = JSON.stringify(rows);
      const manifest = JSON.stringify({
        ['schema_version']: 1,
        ['exported_at']: '2026-01-01T00:00:00Z',
        artifacts: [
          {
            path,
            size: Buffer.byteLength(content),
            sha256: createHash('sha256').update(content).digest('hex'),
          },
        ],
      });
      writeFileSync(path, content);
      writeFileSync(manifestPath, manifest);
      writeFileSync(
        configPath,
        JSON.stringify({
          ['schema_version']: 1,
          environment: 'local',
          ['manifest_id']: `sha256:${createHash('sha256').update(manifest).digest('hex')}`,
          ['manifest_path']: manifestPath,
          collections: [{ name: 'drupal-user-players', path }],
        }),
      );
      return loadPayloadInput(configPath);
    };
    const fixture = [
      {
        uid: 901,
        ['player_name']: 'Synthetic One',
        ['player_status']: 'reserve',
      },
      {
        uid: 902,
        ['player_name']: 'Synthetic Two',
        ['player_status']: 'historical',
      },
    ];
    const options = await load(fixture);

    const existing = await payload.create({
      collection: 'players',
      data: { name: 'Existing fixture', status: 'active' },
    });
    const firstProjection = options.records[0];
    if (!firstProjection) {
      throw new Error('Missing projection fixture');
    }
    await expect(
      applyPayloadRecord(payload, firstProjection, 'guard-fixture', false),
    ).rejects.toThrow('requires reconciliation');
    await expect(
      runPayloadRecords(payload, { ...options, dryRun: true }),
    ).rejects.toThrow('requires reconciliation');
    await expect(
      runPayloadRecords(payload, { ...options, dryRun: false }),
    ).rejects.toThrow('requires reconciliation');
    await payload.delete({ collection: 'players', id: existing.id });
    const generic = {
      sourceType: 'player',
      sourceId: '901',
      collection: 'players',
      data: { name: 'Existing fixture' },
    } as const;
    const genericOptions = { ...options, records: [generic] };
    expect(
      (await runPayloadRecords(payload, { ...genericOptions, dryRun: true }))
        .summary.creates,
    ).toBe(1);
    expect(
      (await runPayloadRecords(payload, { ...genericOptions, dryRun: false }))
        .summary.creates,
    ).toBe(1);
    expect(
      (await runPayloadRecords(payload, { ...genericOptions, dryRun: true }))
        .summary.unchanged,
    ).toBe(1);
    expect(
      (await runPayloadRecords(payload, { ...genericOptions, dryRun: false }))
        .summary.unchanged,
    ).toBe(1);
    await expect(
      runPayloadRecords(payload, { ...options, dryRun: true }),
    ).rejects.toThrow('requires reconciliation');
    await expect(
      runPayloadRecords(payload, { ...options, dryRun: false }),
    ).rejects.toThrow('requires reconciliation');
    expect(
      (
        await payload.find({
          collection: 'players',
          where: { name: { equals: 'Synthetic One' } },
        })
      ).totalDocs,
    ).toBe(0);
    await payload.delete({
      collection: 'source-records',
      where: { sourceType: { equals: 'player' }, sourceId: { equals: '901' } },
    });
    await payload.delete({
      collection: 'players',
      where: { name: { equals: 'Existing fixture' } },
    });
    const dry = await runPayloadRecords(payload, { ...options, dryRun: true });
    expect(dry.summary.creates).toBe(2);
    expect(
      (
        await payload.find({
          collection: 'source-records',
          where: { sourceType: { equals: 'drupal-user-player' } },
        })
      ).totalDocs,
    ).toBe(0);
    expect(
      (await runPayloadRecords(payload, { ...options, dryRun: false })).summary
        .creates,
    ).toBe(2);
    expect(
      (await runPayloadRecords(payload, { ...options, dryRun: false })).summary
        .unchanged,
    ).toBe(2);
    await expect(
      runPayloadRecords(payload, { ...genericOptions, dryRun: true }),
    ).rejects.toThrow('Cannot mix player import namespaces');
    await expect(
      runPayloadRecords(payload, { ...genericOptions, dryRun: false }),
    ).rejects.toThrow('Cannot mix player import namespaces');
    await expect(
      applyPayloadRecord(payload, generic, 'generic-bypass', false),
    ).rejects.toThrow('Cannot mix player import namespaces');
    const badId = { ...firstProjection, sourceId: '0901' };
    const badTarget = { ...firstProjection, collection: 'teams' as const };
    await expect(
      runPayloadRecords(payload, {
        ...options,
        records: [badId],
        dryRun: true,
      }),
    ).rejects.toThrow('Invalid Drupal user player identity');
    await expect(
      runPayloadRecords(payload, {
        ...options,
        records: [badId],
        dryRun: false,
      }),
    ).rejects.toThrow('Invalid Drupal user player identity');
    await expect(
      applyPayloadRecord(payload, badTarget, 'bad-target', false),
    ).rejects.toThrow('Invalid Drupal user player identity');
    await expect(
      runPayloadRecords(payload, {
        ...options,
        records: [badTarget],
        dryRun: true,
      }),
    ).rejects.toThrow('Invalid Drupal user player identity');
    await expect(
      runPayloadRecords(payload, {
        ...options,
        records: [badTarget],
        dryRun: false,
      }),
    ).rejects.toThrow('Invalid Drupal user player identity');
    const changed = await load([
      { ...fixture[0], ['player_name']: 'Synthetic Changed' },
    ]);
    expect(
      (await runPayloadRecords(payload, { ...changed, dryRun: false })).summary
        .updates,
    ).toBe(1);
    const mappings = await payload.find({
      collection: 'source-records',
      where: { sourceType: { equals: 'drupal-user-player' } },
    });
    expect(mappings.totalDocs).toBe(2);
    expect(mappings.docs).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          sourceId: '901',
          targetCollection: 'players',
        }),
        expect.objectContaining({
          sourceId: '902',
          targetCollection: 'players',
        }),
      ]),
    );
    expect(
      (
        await payload.find({
          collection: 'players',
          where: { name: { equals: 'Synthetic Two' } },
        })
      ).totalDocs,
    ).toBe(1);
    const report = await payload.find({
      collection: 'import-runs',
      where: { runId: { equals: dry.runId } },
    });
    expect(JSON.stringify(report.docs)).not.toContain('Synthetic One');
    await expect(load([{ ...fixture[0], password: 'secret' }])).rejects.toThrow(
      'Invalid Drupal user projection',
    );
    await expect(load([fixture[0], fixture[0]])).rejects.toThrow(
      'Duplicate source identity',
    );
    await expect(load([{ ...fixture[0], uid: 0 }])).rejects.toThrow(
      'Invalid Drupal user ID',
    );
    await expect(
      load([{ ...fixture[0], ['player_status']: 'unknown' }]),
    ).rejects.toThrow('Invalid reviewed player status');
  }, 30_000);
  it('reconciles ordered season team links non-destructively and reports unresolved or retained links', async () => {
    const teamRecords: ImportRecord[] = [
      {
        sourceType: 'team',
        sourceId: 'st-1',
        collection: 'teams',
        data: { name: 'Season Team Alpha' },
      },
      {
        sourceType: 'team',
        sourceId: 'st-2',
        collection: 'teams',
        data: { name: 'Season Team Beta' },
      },
    ];
    const teamRun = await runPayloadRecords(payload, {
      manifestId: 'season-teams-setup',
      sourceTimestamp: '2026-01-01T00:00:00Z',
      environment: 'local',
      dryRun: false,
      records: teamRecords,
    });
    expect(teamRun.summary.creates).toBe(2);
    const manualTeam = await payload.create({
      collection: 'teams',
      overrideAccess: true,
      data: { name: 'Manual Season Team', slug: 'manual-season-team' },
    });
    const seasonReferences = [
      {
        field: 'teams',
        sourceType: 'team',
        sourceId: 'st-2',
        targetCollection: 'teams',
      },
      {
        field: 'teams',
        sourceType: 'team',
        sourceId: 'st-1',
        targetCollection: 'teams',
      },
    ];
    const seasonRecord: ImportRecord = {
      sourceType: 'season',
      sourceId: 's-1',
      collection: 'seasons',
      reconcileTeams: true,
      data: { name: '2026-2027' },
      references: seasonReferences,
    };
    const drySeason = await runPayloadRecords(payload, {
      manifestId: 'season-teams-dry',
      sourceTimestamp: '2026-01-01T00:00:00Z',
      environment: 'local',
      dryRun: true,
      records: [seasonRecord],
    });
    expect(drySeason.summary.creates).toBe(1);
    expect(
      (
        await payload.find({
          collection: 'seasons',
          where: { name: { equals: '2026-2027' } },
        })
      ).totalDocs,
    ).toBe(0);
    const createdSeason = await runPayloadRecords(payload, {
      manifestId: 'season-teams-apply',
      sourceTimestamp: '2026-01-01T00:00:00Z',
      environment: 'local',
      dryRun: false,
      records: [seasonRecord],
    });
    expect(createdSeason.summary.creates).toBe(1);
    const repeatSeason = await runPayloadRecords(payload, {
      manifestId: 'season-teams-repeat',
      sourceTimestamp: '2026-01-01T00:00:00Z',
      environment: 'local',
      dryRun: false,
      records: [seasonRecord],
    });
    expect(repeatSeason.summary.unchanged).toBe(1);
    const foundSeason = await payload.find({
      collection: 'seasons',
      where: { name: { equals: '2026-2027' } },
      depth: 1,
    });
    expect(foundSeason.totalDocs).toBe(1);
    const seasonDoc = foundSeason.docs.at(0);
    if (!seasonDoc) {
      throw new Error('Missing season fixture');
    }
    const readTeams = (doc: unknown) => {
      const teams =
        typeof doc === 'object' && doc !== null && 'teams' in doc
          ? doc.teams
          : undefined;
      return (Array.isArray(teams) ? teams : []) as (
        number | { id: number; name?: string }
      )[];
    };
    expect(
      readTeams(seasonDoc).map((team) =>
        typeof team === 'object' ? team.name : team,
      ),
    ).toEqual(['Season Team Beta', 'Season Team Alpha']);
    await payload.update({
      collection: 'seasons',
      id: seasonDoc.id,
      overrideAccess: true,
      data: {
        teams: [
          ...readTeams(seasonDoc).map((team) =>
            typeof team === 'object' ? team.id : team,
          ),
          manualTeam.id,
        ],
      },
    });
    const unresolvedSeason = await runPayloadRecords(payload, {
      manifestId: 'season-teams-unresolved',
      sourceTimestamp: '2026-01-01T00:00:00Z',
      environment: 'local',
      dryRun: false,
      records: [
        {
          ...seasonRecord,
          references: [
            ...seasonReferences,
            {
              field: 'teams',
              sourceType: 'team',
              sourceId: 'st-missing',
              targetCollection: 'teams',
            },
          ],
        },
      ],
    });
    expect(unresolvedSeason.summary.skipped).toBe(1);
    expect(unresolvedSeason.summary.unresolvedReferences).toBe(1);
    const reconciled = await runPayloadRecords(payload, {
      manifestId: 'season-teams-reconcile',
      sourceTimestamp: '2026-01-01T00:00:00Z',
      environment: 'local',
      dryRun: false,
      records: [
        {
          ...seasonRecord,
          references: [seasonReferences[1]],
        },
      ],
    });
    expect(reconciled.summary.updates).toBe(1);
    expect(reconciled.summary.retainedTeamLinks).toBe(2);
    expect(reconciled.summary.retainedSeasons).toEqual([
      { sourceType: 'season', sourceId: 's-1', count: 2 },
    ]);
    const repeatReconciled = await runPayloadRecords(payload, {
      manifestId: 'season-teams-reconcile-repeat',
      sourceTimestamp: '2026-01-01T00:00:00Z',
      environment: 'local',
      dryRun: false,
      records: [
        {
          ...seasonRecord,
          references: [seasonReferences[1]],
        },
      ],
    });
    expect(repeatReconciled.summary.unchanged).toBe(1);
    expect(repeatReconciled.summary.retainedTeamLinks).toBe(2);
    const updatedSeason = await payload.findByID({
      collection: 'seasons',
      id: seasonDoc.id,
      depth: 1,
    });
    expect(
      readTeams(updatedSeason).map((team) =>
        typeof team === 'object' ? team.name : team,
      ),
    ).toEqual(['Season Team Alpha', 'Season Team Beta', 'Manual Season Team']);
  }, 30_000);
  it('imports drupal-users with role-grants, explicit email crosswalks, and non-destructive Players.user linking', async () => {
    await payload.delete({
      collection: 'source-records',
      where: { id: { exists: true } },
      overrideAccess: true,
    });
    await payload.delete({
      collection: 'players',
      where: { id: { exists: true } },
      overrideAccess: true,
    });
    await payload.delete({
      collection: 'users',
      where: { id: { exists: true } },
      overrideAccess: true,
    });

    const manualUser = await payload.create({
      collection: 'users',
      overrideAccess: true,
      context: { skipFirstUserBootstrap: true },
      data: {
        email: 'manual.keeper@example.invalid',
        password: 'synthetic-test-password-1',
        displayName: 'Manual Keeper',
        roles: ['member'],
      },
    });
    const bootstrappedUser = await payload.create({
      collection: 'users',
      overrideAccess: true,
      data: {
        email: 'bootstrap.admin@example.invalid',
        password: 'synthetic-test-password-2',
        displayName: 'Bootstrap Admin',
        roles: ['administrator'],
      },
    });

    const playerRun = await runPayloadRecords(payload, {
      manifestId: 'users-player-setup',
      sourceTimestamp: '2026-01-01T00:00:00Z',
      environment: 'local',
      dryRun: false,
      records: [
        {
          sourceType: 'drupal-user-player',
          sourceId: '101',
          collection: 'players',
          data: { name: 'Player Auto', status: 'active' },
        },
        {
          sourceType: 'drupal-user-player',
          sourceId: '102',
          collection: 'players',
          data: { name: 'Player Manual', status: 'active' },
        },
      ],
    });
    expect(playerRun.summary.creates).toBe(2);

    const manualPlayer = await payload.find({
      collection: 'players',
      where: { name: { equals: 'Player Manual' } },
    });
    const manualPlayerId = manualPlayer.docs.at(0)?.id;
    if (!manualPlayerId) {
      throw new Error('Missing manual player');
    }
    await payload.update({
      collection: 'players',
      id: manualPlayerId,
      overrideAccess: true,
      data: { user: manualUser.id },
    });

    const userRecords: ImportRecord[] = [
      {
        sourceType: 'drupal-user',
        sourceId: '101',
        collection: 'users',
        data: {
          name: 'Player Auto',
          displayName: 'Player Auto',
          email: 'player.auto@example.invalid',
          roles: ['treasurer', 'member'],
        },
      },
      {
        sourceType: 'drupal-user',
        sourceId: '102',
        collection: 'users',
        data: {
          name: 'Player Manual',
          displayName: 'Player Manual',
          email: 'player.manual@example.invalid',
          roles: ['member'],
        },
      },
    ];

    const dryUsers = await runPayloadRecords(payload, {
      manifestId: 'users-dry',
      sourceTimestamp: '2026-01-01T00:00:00Z',
      environment: 'local',
      dryRun: true,
      records: userRecords,
    });
    expect(dryUsers.summary.creates).toBe(2);
    expect(
      (
        await payload.find({
          collection: 'users',
          where: { email: { equals: 'player.auto@example.invalid' } },
        })
      ).totalDocs,
    ).toBe(0);

    const appliedUsers = await runPayloadRecords(payload, {
      manifestId: 'users-apply',
      sourceTimestamp: '2026-01-01T00:00:00Z',
      environment: 'local',
      dryRun: false,
      records: userRecords,
    });
    expect(appliedUsers.summary.creates).toBe(2);
    expect(appliedUsers.summary.linkedPlayers).toBe(1);
    expect(appliedUsers.summary.preservedPlayerLinks).toBe(1);

    const autoUserDoc = (
      await payload.find({
        collection: 'users',
        where: { email: { equals: 'player.auto@example.invalid' } },
      })
    ).docs.at(0);
    if (!autoUserDoc) {
      throw new Error('Missing imported user');
    }
    const autoGrant = await payload.find({
      collection: 'role-grants',
      where: { user: { equals: autoUserDoc.id } },
    });
    expect(autoGrant.docs.at(0)?.roles).toEqual(['treasurer', 'member']);

    const autoPlayerDoc = (
      await payload.find({
        collection: 'players',
        where: { name: { equals: 'Player Auto' } },
        depth: 0,
      })
    ).docs.at(0);
    expect(autoPlayerDoc?.user).toBe(autoUserDoc.id);

    const manualPlayerDoc = await payload.findByID({
      collection: 'players',
      id: manualPlayerId,
      depth: 0,
    });
    expect(manualPlayerDoc.user).toBe(manualUser.id);

    const repeatUsers = await runPayloadRecords(payload, {
      manifestId: 'users-repeat',
      sourceTimestamp: '2026-01-01T00:00:00Z',
      environment: 'local',
      dryRun: false,
      records: userRecords,
    });
    expect(repeatUsers.summary.unchanged).toBe(2);
    expect(repeatUsers.summary.preservedPlayerLinks).toBe(1);

    const updatedRoles = await runPayloadRecords(payload, {
      manifestId: 'users-role-update',
      sourceTimestamp: '2026-01-01T00:00:00Z',
      environment: 'local',
      dryRun: false,
      records: [
        {
          ...userRecords[0],
          data: {
            ...userRecords[0].data,
            roles: ['director', 'treasurer', 'member'],
          },
        },
      ],
    });
    expect(updatedRoles.summary.updates).toBe(1);
    const updatedGrant = await payload.find({
      collection: 'role-grants',
      where: { user: { equals: autoUserDoc.id } },
    });
    expect(updatedGrant.docs.at(0)?.roles).toEqual([
      'director',
      'treasurer',
      'member',
    ]);

    const unmappedBootstrapped: ImportRecord = {
      sourceType: 'drupal-user',
      sourceId: '103',
      collection: 'users',
      data: {
        name: 'Bootstrap Admin',
        displayName: 'Bootstrap Admin',
        email: 'bootstrap.admin@example.invalid',
        roles: ['administrator'],
      },
    };
    await expect(
      runPayloadRecords(payload, {
        manifestId: 'users-crosswalk-missing',
        sourceTimestamp: '2026-01-01T00:00:00Z',
        environment: 'local',
        dryRun: false,
        records: [unmappedBootstrapped],
      }),
    ).rejects.toThrow('Existing user email requires explicit crosswalk');

    const crosswalked = await runPayloadRecords(payload, {
      manifestId: 'users-crosswalk-apply',
      sourceTimestamp: '2026-01-01T00:00:00Z',
      environment: 'local',
      dryRun: false,
      records: [
        {
          ...unmappedBootstrapped,
          existingTargetId: String(bootstrappedUser.id),
        },
      ],
    });
    expect(crosswalked.summary.updates).toBe(1);
    const repeatCrosswalked = await runPayloadRecords(payload, {
      manifestId: 'users-crosswalk-repeat',
      sourceTimestamp: '2026-01-01T00:00:00Z',
      environment: 'local',
      dryRun: false,
      records: [unmappedBootstrapped],
    });
    expect(repeatCrosswalked.summary.unchanged).toBe(1);
  }, 30_000);

  it('imports matches with resolved references, reports unresolved links, and reconciles repeat runs', async () => {
    const refs: ImportRecord[] = [
      {
        sourceType: 'league',
        sourceId: 'm-league',
        collection: 'leagues',
        data: { name: 'Match League' },
      },
      {
        sourceType: 'venue',
        sourceId: 'm-venue',
        collection: 'venues',
        data: { name: 'Match Venue' },
      },
      {
        sourceType: 'season',
        sourceId: 'm-season',
        collection: 'seasons',
        data: { name: '2025-2026' },
      },
      {
        sourceType: 'team',
        sourceId: 'm-home',
        collection: 'teams',
        data: { name: 'Match Home' },
      },
      {
        sourceType: 'team',
        sourceId: 'm-away',
        collection: 'teams',
        data: { name: 'Match Away' },
      },
    ];
    expect(
      (
        await runPayloadRecords(payload, {
          manifestId: 'match-refs-setup',
          sourceTimestamp: '2026-01-01T00:00:00Z',
          environment: 'local',
          dryRun: false,
          records: refs,
        })
      ).summary.creates,
    ).toBe(5);

    const matchRecord: ImportRecord = {
      sourceType: 'match',
      sourceId: 'm-100',
      collection: 'matches',
      data: {
        title: 'Match Home - Match Away',
        date: '2025-09-10T20:00:00.000Z',
        status: 'played',
        homeScore: 4,
        awayScore: 2,
      },
      references: [
        {
          field: 'season',
          sourceType: 'season',
          sourceId: 'm-season',
          targetCollection: 'seasons',
        },
        {
          field: 'league',
          sourceType: 'league',
          sourceId: 'm-league',
          targetCollection: 'leagues',
        },
        {
          field: 'homeTeam',
          sourceType: 'team',
          sourceId: 'm-home',
          targetCollection: 'teams',
        },
        {
          field: 'awayTeam',
          sourceType: 'team',
          sourceId: 'm-away',
          targetCollection: 'teams',
        },
        {
          field: 'venue',
          sourceType: 'venue',
          sourceId: 'm-venue',
          targetCollection: 'venues',
        },
      ],
    };

    const dry = await runPayloadRecords(payload, {
      manifestId: 'match-dry',
      sourceTimestamp: '2026-01-01T00:00:00Z',
      environment: 'local',
      dryRun: true,
      records: [matchRecord],
    });
    expect(dry.summary.creates).toBe(1);
    expect(
      (
        await payload.find({
          collection: 'matches',
          where: { title: { equals: 'Match Home - Match Away' } },
        })
      ).totalDocs,
    ).toBe(0);

    const applied = await runPayloadRecords(payload, {
      manifestId: 'match-apply',
      sourceTimestamp: '2026-01-01T00:00:00Z',
      environment: 'local',
      dryRun: false,
      records: [matchRecord],
    });
    expect(applied.summary.creates).toBe(1);

    const repeat = await runPayloadRecords(payload, {
      manifestId: 'match-repeat',
      sourceTimestamp: '2026-01-01T00:00:00Z',
      environment: 'local',
      dryRun: false,
      records: [matchRecord],
    });
    expect(repeat.summary.unchanged).toBe(1);

    const unresolved = await runPayloadRecords(payload, {
      manifestId: 'match-unresolved',
      sourceTimestamp: '2026-01-01T00:00:00Z',
      environment: 'local',
      dryRun: false,
      records: [
        {
          ...matchRecord,
          sourceId: 'm-101',
          references: [
            {
              field: 'venue',
              sourceType: 'venue',
              sourceId: 'missing-venue',
              targetCollection: 'venues',
            },
          ],
        },
      ],
    });
    expect(unresolved.summary.skipped).toBe(1);
    expect(unresolved.summary.unresolvedReferences).toBe(1);
  }, 30_000);
  it('extracts UTC Drupal dates and keeps repeated imports unchanged across timezones', async () => {
    const sqlPath = join(directory, 'synthetic-matches.sql');
    const extractedPaths = ['UTC', 'Europe/Brussels'].map((tz, index) => {
      const output = join(directory, `extracted-${index}.json`);
      const report = join(directory, `extracted-report-${index}.json`);
      if (index === 0) {
        const fixture = execFileSync('python3', [
          '-c',
          "import sys; sys.path.insert(0, 'scripts/migration'); from test_extract_drupal_matches import FIXTURE_SQL; sys.stdout.buffer.write(FIXTURE_SQL)",
        ]);
        writeFileSync(sqlPath, fixture);
      }
      execFileSync(
        'python3',
        [
          'scripts/migration/extract_drupal_matches.py',
          '--sql',
          sqlPath,
          '--output',
          output,
          '--report',
          report,
        ],
        { env: { ...process.env, ['TZ']: tz } },
      );
      return output;
    });
    const bytes = readFileSync(extractedPaths[0]);
    expect(bytes.equals(readFileSync(extractedPaths[1]))).toBe(true);
    const manifestPath = join(directory, 'extracted-manifest.json');
    const configPath = join(directory, 'extracted-config.json');
    const manifest = JSON.stringify({
      ['schema_version']: 1,
      ['exported_at']: '2026-01-01T00:00:00Z',
      artifacts: [
        {
          path: extractedPaths[0],
          size: bytes.length,
          sha256: createHash('sha256').update(bytes).digest('hex'),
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
        collections: [{ name: 'matches', path: extractedPaths[0] }],
      }),
    );
    const loaded = await loadPayloadInput(configPath);
    const match = loaded.records.find((record) => record.sourceId === '100');
    expect(match?.data.date).toBe('2025-09-10T20:00:00.000Z');
    expect(match).toBeDefined();
    if (!match) {
      throw new Error('Missing fixture match');
    }
    const refs: ImportRecord[] = [
      {
        sourceType: 'season',
        sourceId: '30',
        collection: 'seasons',
        data: { name: 'Extract Season' },
      },
      {
        sourceType: 'league',
        sourceId: '10',
        collection: 'leagues',
        data: { name: 'Extract League' },
      },
      {
        sourceType: 'team',
        sourceId: '40',
        collection: 'teams',
        data: { name: 'Extract Home' },
      },
      {
        sourceType: 'team',
        sourceId: '41',
        collection: 'teams',
        data: { name: 'Extract Away' },
      },
      {
        sourceType: 'venue',
        sourceId: '20',
        collection: 'venues',
        data: { name: 'Extract Venue' },
      },
    ];
    await runPayloadRecords(payload, {
      manifestId: 'extracted-refs',
      sourceTimestamp: '2026-01-01T00:00:00Z',
      environment: 'local',
      dryRun: false,
      records: refs,
    });
    const priorTz = process.env.TZ;
    try {
      vi.stubEnv('TZ', 'UTC');
      const first = await runPayloadRecords(payload, {
        manifestId: 'extracted-first',
        sourceTimestamp: '2026-01-01T00:00:00Z',
        environment: 'local',
        dryRun: false,
        records: [match],
      });
      vi.stubEnv('TZ', 'Europe/Brussels');
      const second = await runPayloadRecords(payload, {
        manifestId: 'extracted-repeat',
        sourceTimestamp: '2026-01-01T00:00:00Z',
        environment: 'local',
        dryRun: false,
        records: [match],
      });
      expect(first.summary.creates).toBe(1);
      expect(second.summary.unchanged).toBe(1);
      expect(second.summary.updates).toBe(0);
    } finally {
      vi.stubEnv('TZ', priorTz);
    }
  }, 30_000);
  it('extracts previews, reports missing mappings, creates a draft and preserves edited drafts', async () => {
    const sql = join(directory, 'preview-fixture.sql');
    const output = join(directory, 'preview-extracted.json');
    const report = join(directory, 'preview-report.json');
    const fixture = execFileSync('python3', [
      '-c',
      "import sys; sys.path.insert(0,'scripts/migration'); from test_extract_drupal_previews import FIXTURE; sys.stdout.buffer.write(FIXTURE)",
    ]);
    writeFileSync(sql, fixture);
    execFileSync('python3', [
      'scripts/migration/extract_drupal_previews.py',
      '--sql',
      sql,
      '--output',
      output,
      '--report',
      report,
    ]);
    const bytes = readFileSync(output);
    const manifestPath = join(directory, 'preview-manifest.json');
    const configPath = join(directory, 'preview-config.json');
    const manifest = JSON.stringify({
      ['schema_version']: 1,
      ['exported_at']: '2026-01-01T00:00:00Z',
      artifacts: [
        {
          path: output,
          size: bytes.length,
          sha256: createHash('sha256').update(bytes).digest('hex'),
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
        collections: [{ name: 'previews', path: output }],
      }),
    );
    const records = (await loadPayloadInput(configPath)).records;
    expect(records).toHaveLength(1);
    const run = (dryRun: boolean) =>
      runPayloadRecords(payload, {
        manifestId: 'preview-fixture',
        sourceTimestamp: '2026-01-01T00:00:00Z',
        environment: 'local',
        dryRun,
        records,
      });
    const missing = await run(false);
    expect(missing.summary.skipped).toBe(1);
    expect(missing.summary.unresolvedReferences).toBe(3);
    const match = await payload.create({
      collection: 'matches',
      data: { title: 'Preview Match', date: '2025-01-01T00:00:00Z' },
      overrideAccess: true,
    });
    const author = await payload.create({
      collection: 'users',
      data: {
        email: 'preview-fixture@example.test',
        password: 'synthetic-password',
        roles: ['editor'],
      },
      overrideAccess: true,
      context: { skipFirstUserBootstrap: true },
    });
    await payload.create({
      collection: 'source-records',
      data: {
        sourceType: 'match',
        sourceId: '10',
        targetCollection: 'matches',
        targetId: String(match.id),
      },
      overrideAccess: true,
    });
    await payload.create({
      collection: 'source-records',
      data: {
        sourceType: 'drupal-user',
        sourceId: '2',
        targetCollection: 'users',
        targetId: String(author.id),
      },
      overrideAccess: true,
    });
    expect((await run(true)).summary.creates).toBe(1);
    expect(
      (await payload.count({ collection: 'previews', overrideAccess: true }))
        .totalDocs,
    ).toBe(0);
    expect((await run(false)).summary.creates).toBe(1);
    expect((await run(false)).summary.unchanged).toBe(1);
    const mapping = await payload.find({
      collection: 'source-records',
      where: {
        and: [
          { sourceType: { equals: 'preview' } },
          { sourceId: { equals: '100' } },
        ],
      },
      overrideAccess: true,
    });
    const mappingDoc: unknown = mapping.docs[0];
    if (
      typeof mappingDoc !== 'object' ||
      mappingDoc === null ||
      !('targetId' in mappingDoc) ||
      typeof mappingDoc.targetId !== 'string'
    ) {
      throw new Error('Missing preview mapping');
    }
    const id = mappingDoc.targetId;
    const created = await payload.findByID({
      collection: 'previews',
      id,
      draft: true,
      depth: 0,
      overrideAccess: true,
    });
    expect(created._status).toBe('draft');
    expect(created.author).toBe(author.id);
    expect(created.owner).toBe(author.id);
    expect(created.match).toBe(match.id);
    await payload.update({
      collection: 'previews',
      id,
      draft: true,
      data: { title: 'Manual edit' },
      overrideAccess: true,
    });
    const changed = await run(false);
    expect(changed.summary.skipped).toBe(1);
    expect(changed.summary.reviews[0].reason).toBe('preview_changed');
    expect(changed.summary.unresolvedReferences).toBe(0);
    expect(
      (
        await payload.findByID({
          collection: 'previews',
          id,
          draft: true,
          overrideAccess: true,
        })
      ).title,
    ).toBe('Manual edit');

    await payload.delete({ collection: 'previews', id, overrideAccess: true });
    const following: ImportRecord = {
      sourceType: 'team',
      sourceId: 'after-deleted-preview',
      collection: 'teams',
      data: { name: 'Following record' },
    };
    const assertAfterDelete = async (dryRun: boolean) => {
      const result = await runPayloadRecords(payload, {
        manifestId: 'preview-after-delete',
        sourceTimestamp: '2026-01-01T00:00:00Z',
        environment: 'local',
        dryRun,
        records: [...records, following],
      });
      expect(result.summary.skipped).toBe(1);
      expect(result.summary.creates).toBe(1);
      expect(result.summary.errors).toBe(0);
      expect(result.summary.reviews).toEqual([
        { sourceType: 'preview', sourceId: '100', reason: 'preview_missing' },
      ]);
      const mappings = await payload.find({
        collection: 'source-records',
        where: {
          and: [
            { sourceType: { equals: 'preview' } },
            { sourceId: { equals: '100' } },
          ],
        },
        overrideAccess: true,
      });
      expect(mappings.totalDocs).toBe(1);
      expect(
        (mappings.docs[0] as unknown as { targetId: string }).targetId,
      ).toBe(id);
      await expect(
        payload.findByID({
          collection: 'previews',
          id,
          draft: true,
          overrideAccess: true,
        }),
      ).rejects.toThrow();
      const followingMappings = await payload.find({
        collection: 'source-records',
        where: {
          and: [
            { sourceType: { equals: 'team' } },
            { sourceId: { equals: 'after-deleted-preview' } },
          ],
        },
        overrideAccess: true,
      });
      expect(followingMappings.totalDocs).toBe(dryRun ? 0 : 1);
    };
    await assertAfterDelete(true);
    await assertAfterDelete(false);
  }, 30_000);

  it('extracts reports, defers blikvanger, creates a draft, preserves edits, and handles deleted reports', async () => {
    const sqlPath = join(directory, 'report-fixture.sql');
    const outDir = join(directory, 'report-out');
    const output = join(outDir, 'reports.json');
    const reportPath = join(outDir, 'report.json');
    const manifestPath = join(directory, 'report-manifest.json');
    const configPath = join(directory, 'report-config.json');
    const fixture = execFileSync('python3', [
      '-c',
      "import sys; sys.path.insert(0,'scripts/migration'); from test_extract_drupal_reports import FIXTURE; sys.stdout.buffer.write(FIXTURE)",
    ]);
    writeFileSync(sqlPath, fixture);
    execFileSync('python3', [
      join(process.cwd(), 'scripts/migration/extract_drupal_reports.py'),
      '--sql',
      sqlPath,
      '--output',
      output,
      '--report',
      reportPath,
    ]);
    const extractionReport = JSON.parse(readFileSync(reportPath, 'utf8')) as {
      ['deferred_for_review']: {
        nid: number;
        field: string;
        ['target_nid']: number;
      }[];
    };
    expect(extractionReport['deferred_for_review']).toEqual([
      {
        nid: 2100,
        field: 'field_blikvanger',
        ['target_nid']: 1012,
        reason: 'deferred_until_m4_media',
      },
    ]);
    const content = readFileSync(output);
    const manifest = JSON.stringify({
      ['schema_version']: 1,
      ['exported_at']: '2026-01-01T00:00:00Z',
      artifacts: [
        {
          path: output,
          size: content.length,
          sha256: createHash('sha256').update(content).digest('hex'),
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
        collections: [{ name: 'reports', path: output }],
      }),
    );
    const records = (await loadPayloadInput(configPath)).records;
    expect(records).toHaveLength(1);
    const run = (dryRun: boolean) =>
      runPayloadRecords(payload, {
        manifestId: 'report-fixture',
        sourceTimestamp: '2026-01-01T00:00:00Z',
        environment: 'local',
        dryRun,
        records,
      });
    const missing = await run(false);
    expect(missing.summary.skipped).toBe(1);
    expect(missing.summary.unresolvedReferences).toBe(3);
    const match = await payload.create({
      collection: 'matches',
      data: { title: 'Report Match', date: '2025-01-01T00:00:00Z' },
      overrideAccess: true,
    });
    const author = await payload.create({
      collection: 'users',
      data: {
        email: 'report-fixture@example.test',
        password: 'synthetic-password',
        roles: ['editor'],
      },
      overrideAccess: true,
      context: { skipFirstUserBootstrap: true },
    });
    await payload.create({
      collection: 'source-records',
      data: {
        sourceType: 'match',
        sourceId: '1010',
        targetCollection: 'matches',
        targetId: String(match.id),
        importRun: missing.runId,
      },
      overrideAccess: true,
    });
    await payload.create({
      collection: 'source-records',
      data: {
        sourceType: 'drupal-user',
        sourceId: '2002',
        targetCollection: 'users',
        targetId: String(author.id),
        importRun: missing.runId,
      },
      overrideAccess: true,
    });
    const dry = await run(true);
    expect(dry.summary.creates).toBe(1);
    expect(
      (
        await payload.find({
          collection: 'reports',
          draft: true,
          overrideAccess: true,
        })
      ).totalDocs,
    ).toBe(0);
    expect((await run(false)).summary.creates).toBe(1);
    await expect(
      payload.find({ collection: 'reports', overrideAccess: false }),
    ).rejects.toThrow();
    const created = (
      await payload.find({
        collection: 'reports',
        draft: true,
        overrideAccess: true,
      })
    ).docs[0] as unknown as { id: number; _status?: string };
    const id = created.id;
    expect(created._status).toBe('draft');
    expect((await run(false)).summary.unchanged).toBe(1);

    await payload.update({
      collection: 'reports',
      id,
      draft: true,
      data: { title: 'Edited report' },
      overrideAccess: true,
    });
    const edited = await run(false);
    expect(edited.summary.skipped).toBe(1);
    expect(edited.summary.reviews).toEqual([
      { sourceType: 'report', sourceId: '2100', reason: 'report_changed' },
    ]);

    await payload.delete({ collection: 'reports', id, overrideAccess: true });
    const following: ImportRecord = {
      sourceType: 'team',
      sourceId: 'after-deleted-report',
      collection: 'teams',
      data: { name: 'Following team' },
    };
    const assertAfterDelete = async (dryRun: boolean) => {
      const result = await runPayloadRecords(payload, {
        manifestId: 'report-after-delete',
        sourceTimestamp: '2026-01-01T00:00:00Z',
        environment: 'local',
        dryRun,
        records: [...records, following],
      });
      expect(result.summary.skipped).toBe(1);
      expect(result.summary.creates).toBe(1);
      expect(result.summary.errors).toBe(0);
      expect(result.summary.reviews).toEqual([
        { sourceType: 'report', sourceId: '2100', reason: 'report_missing' },
      ]);
      const followingMappings = await payload.find({
        collection: 'source-records',
        where: {
          and: [
            { sourceType: { equals: 'team' } },
            { sourceId: { equals: 'after-deleted-report' } },
          ],
        },
        overrideAccess: true,
      });
      expect(followingMappings.totalDocs).toBe(dryRun ? 0 : 1);
    };
    await assertAfterDelete(true);
    await assertAfterDelete(false);
  }, 30_000);

  it('extracts news, defers image/blikvanger, creates drafts with slugs, preserves edits, and handles deleted news', async () => {
    const sqlPath = join(directory, 'news-fixture.sql');
    const outDir = join(directory, 'news-out');
    const output = join(outDir, 'news.json');
    const reportPath = join(outDir, 'report.json');
    const manifestPath = join(directory, 'news-manifest.json');
    const configPath = join(directory, 'news-config.json');
    const fixture = execFileSync('python3', [
      '-c',
      "import sys; sys.path.insert(0,'scripts/migration'); from test_extract_drupal_news import FIXTURE; sys.stdout.buffer.write(FIXTURE)",
    ]);
    writeFileSync(sqlPath, fixture);
    execFileSync('python3', [
      join(process.cwd(), 'scripts/migration/extract_drupal_news.py'),
      '--sql',
      sqlPath,
      '--output',
      output,
      '--report',
      reportPath,
    ]);
    const extractionReport = JSON.parse(readFileSync(reportPath, 'utf8')) as {
      ['deferred_for_review']: {
        nid: number;
        field: string;
        ['target_fid']?: number;
        ['target_nid']?: number;
      }[];
    };
    expect(extractionReport['deferred_for_review']).toEqual([
      {
        nid: 3100,
        field: 'field_artikel_image',
        ['target_fid']: 501,
        reason: 'deferred_until_m4_media',
      },
      {
        nid: 3100,
        field: 'field_blikvanger',
        ['target_nid']: 3012,
        reason: 'deferred_until_m4_media',
      },
      {
        nid: 3101,
        field: 'field_blikvanger',
        ['target_nid']: 3012,
        reason: 'deferred_until_m4_media',
      },
    ]);
    const content = readFileSync(output);
    const manifest = JSON.stringify({
      ['schema_version']: 1,
      ['exported_at']: '2026-01-01T00:00:00Z',
      artifacts: [
        {
          path: output,
          size: content.length,
          sha256: createHash('sha256').update(content).digest('hex'),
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
        collections: [{ name: 'news', path: output }],
      }),
    );
    const records = (await loadPayloadInput(configPath)).records;
    expect(records).toHaveLength(2);
    const run = (dryRun: boolean) =>
      runPayloadRecords(payload, {
        manifestId: 'news-fixture',
        sourceTimestamp: '2026-01-01T00:00:00Z',
        environment: 'local',
        dryRun,
        records,
      });
    const missing = await run(false);
    expect(missing.summary.skipped).toBe(2);
    expect(missing.summary.unresolvedReferences).toBe(4);
    const author = await payload.create({
      collection: 'users',
      data: {
        email: 'news-fixture@example.test',
        password: 'synthetic-password',
        roles: ['editor'],
      },
      overrideAccess: true,
      context: { skipFirstUserBootstrap: true },
    });
    await payload.create({
      collection: 'source-records',
      data: {
        sourceType: 'drupal-user',
        sourceId: '3002',
        targetCollection: 'users',
        targetId: String(author.id),
        importRun: missing.runId,
      },
      overrideAccess: true,
    });
    const dry = await run(true);
    expect(dry.summary.creates).toBe(2);
    expect(
      (
        await payload.find({
          collection: 'news',
          draft: true,
          overrideAccess: true,
        })
      ).totalDocs,
    ).toBe(0);
    expect((await run(false)).summary.creates).toBe(2);
    await expect(
      payload.find({ collection: 'news', overrideAccess: false }),
    ).rejects.toThrow();
    expect((await run(false)).summary.unchanged).toBe(2);

    const created = (
      await payload.find({
        collection: 'news',
        draft: true,
        where: { slug: { equals: 'season-kickoff' } },
        overrideAccess: true,
      })
    ).docs[0] as unknown as {
      id: number;
      slug: string;
      publishedAt: string;
      _status?: string;
    };
    expect(created._status).toBe('draft');
    expect(created.publishedAt).toBe('2023-11-14T22:13:20.000Z');

    await payload.update({
      collection: 'news',
      id: created.id,
      draft: true,
      data: { title: 'Edited news' },
      overrideAccess: true,
    });
    const edited = await run(false);
    expect(edited.summary.skipped).toBe(1);
    expect(edited.summary.unchanged).toBe(1);
    expect(edited.summary.reviews).toEqual([
      { sourceType: 'news', sourceId: '3100', reason: 'news_changed' },
    ]);

    await payload.delete({
      collection: 'news',
      id: created.id,
      overrideAccess: true,
    });
    const following: ImportRecord = {
      sourceType: 'team',
      sourceId: 'after-deleted-news',
      collection: 'teams',
      data: { name: 'Team after deleted news' },
    };
    const assertAfterDelete = async (dryRun: boolean) => {
      const result = await runPayloadRecords(payload, {
        manifestId: 'news-after-delete',
        sourceTimestamp: '2026-01-01T00:00:00Z',
        environment: 'local',
        dryRun,
        records: [...records, following],
      });
      expect(result.summary.skipped).toBe(1);
      expect(result.summary.unchanged).toBe(1);
      expect(result.summary.creates).toBe(1);
      expect(result.summary.errors).toBe(0);
      expect(result.summary.reviews).toEqual([
        { sourceType: 'news', sourceId: '3100', reason: 'news_missing' },
      ]);
      const followingMappings = await payload.find({
        collection: 'source-records',
        where: {
          and: [
            { sourceType: { equals: 'team' } },
            { sourceId: { equals: 'after-deleted-news' } },
          ],
        },
        overrideAccess: true,
      });
      expect(followingMappings.totalDocs).toBe(dryRun ? 0 : 1);
    };
    await assertAfterDelete(true);
    await assertAfterDelete(false);
  }, 30_000);

  it('detects missing Drupal records without deleting Payload targets, filters by watermark, and isolates/retries/resumes failed runs', async () => {
    const teamA: ImportRecord = {
      sourceType: 'team',
      sourceId: 'inc-a',
      collection: 'teams',
      sourceUpdatedAt: '2026-01-01T00:00:00Z',
      data: { name: 'Team Inc A' },
    };
    const teamB: ImportRecord = {
      sourceType: 'team',
      sourceId: 'inc-b',
      collection: 'teams',
      sourceUpdatedAt: '2026-01-01T00:00:00Z',
      data: { name: 'Team Inc B' },
    };
    const initialTeams: ImportRecord[] = [teamA, teamB];
    await runPayloadRecords(payload, {
      manifestId: 'inc-initial',
      sourceTimestamp: '2026-01-05T00:00:00Z',
      environment: 'local',
      dryRun: false,
      records: initialTeams,
    });

    await expect(
      runPayloadRecords(payload, {
        manifestId: 'inc-invalid',
        sourceTimestamp: '2026-01-06T00:00:00Z',
        environment: 'local',
        dryRun: true,
        records: initialTeams,
        detectMissing: true,
        since: '2026-01-05T00:00:00Z',
      }),
    ).rejects.toThrow(
      'Cannot combine detectMissing with incremental watermark',
    );

    const missingDry = await runPayloadRecords(payload, {
      manifestId: 'inc-missing-dry',
      sourceTimestamp: '2026-01-06T00:00:00Z',
      environment: 'local',
      dryRun: true,
      records: [teamA],
      detectMissing: true,
    });
    expect(missingDry.summary.missingFromSource).toContainEqual(
      expect.objectContaining({
        sourceType: 'team',
        sourceId: 'inc-b',
        targetCollection: 'teams',
      }),
    );
    expect(missingDry.summary.reviews).toContainEqual({
      sourceType: 'team',
      sourceId: 'inc-b',
      reason: 'missing_from_source',
    });
    const stillExists = await payload.find({
      collection: 'teams',
      where: { name: { equals: 'Team Inc B' } },
      overrideAccess: true,
    });
    expect(stillExists.totalDocs).toBe(1);

    const watermarked = await runPayloadRecords(payload, {
      manifestId: 'inc-watermark',
      sourceTimestamp: '2026-01-10T00:00:00Z',
      environment: 'local',
      dryRun: false,
      useLastCompletedWatermark: true,
      records: [
        teamA,
        {
          sourceType: 'team',
          sourceId: 'inc-c',
          collection: 'teams',
          sourceUpdatedAt: '2026-01-08T00:00:00Z',
          data: { name: 'Team Inc C' },
        },
      ],
    });
    expect(watermarked.summary.watermarkApplied).toBe('2026-01-05T00:00:00Z');
    expect(watermarked.summary.watermarkSkipped).toBe(1);
    expect(watermarked.summary.creates).toBe(1);

    const badTeam: ImportRecord = {
      sourceType: 'team',
      sourceId: 'inc-bad',
      collection: 'teams',
      data: { name: '' },
    };
    const goodTeam: ImportRecord = {
      sourceType: 'team',
      sourceId: 'inc-good',
      collection: 'teams',
      data: { name: 'Team Inc Good' },
    };
    const badAndGood: ImportRecord[] = [badTeam, goodTeam];
    await expect(
      runPayloadRecords(payload, {
        manifestId: 'inc-dry-continue',
        sourceTimestamp: '2026-01-11T00:00:00Z',
        environment: 'local',
        dryRun: true,
        continueOnError: true,
        records: badAndGood,
      }),
    ).rejects.toThrow('continueOnError is only supported on apply runs');

    await expect(
      runPayloadRecords(payload, {
        manifestId: 'inc-dry-fail-resume',
        sourceTimestamp: '2026-01-11T00:00:00Z',
        environment: 'local',
        dryRun: true,
        records: [goodTeam, badTeam],
      }),
    ).rejects.toThrow();
    const failedDryRuns = await payload.find({
      collection: 'import-runs',
      where: { manifestId: { equals: 'inc-dry-fail-resume' } },
      limit: 1,
      overrideAccess: true,
    });
    const failedDryRun = failedDryRuns.docs[0] as unknown as {
      runId: string;
      status: string;
      summary: { processedKeys: string[] };
    };
    expect(failedDryRun.status).toBe('failed');
    expect(failedDryRun.summary.processedKeys).toEqual([]);
    await expect(
      runPayloadRecords(payload, {
        manifestId: 'inc-dry-fail-resume',
        sourceTimestamp: '2026-01-11T00:00:00Z',
        environment: 'local',
        dryRun: false,
        resumeRunId: failedDryRun.runId,
        records: [goodTeam, { ...badTeam, data: { name: 'Team Inc Fixed' } }],
      }),
    ).rejects.toThrow('Resume run is not eligible for this manifest');

    const isolated = await runPayloadRecords(payload, {
      manifestId: 'inc-resume-manifest',
      sourceTimestamp: '2026-01-11T00:00:00Z',
      environment: 'local',
      dryRun: false,
      continueOnError: true,
      records: badAndGood,
    });
    expect(isolated.summary.errors).toBe(1);
    expect(isolated.summary.creates).toBe(1);
    expect(isolated.summary.recordErrors).toHaveLength(1);
    expect(isolated.summary.recordErrors[0]?.sourceId).toBe('inc-bad');
    const failedRun = (
      await payload.find({
        collection: 'import-runs',
        where: { runId: { equals: isolated.runId } },
        overrideAccess: true,
      })
    ).docs[0] as unknown as { status: string };
    expect(failedRun.status).toBe('failed');

    const resumed = await runPayloadRecords(payload, {
      manifestId: 'inc-resume-manifest',
      sourceTimestamp: '2026-01-11T00:00:00Z',
      environment: 'local',
      dryRun: false,
      resumeRunId: isolated.runId,
      records: [{ ...badTeam, data: { name: 'Team Inc Fixed' } }, goodTeam],
    });
    expect(resumed.summary.resumedSkipped).toBe(1);
    expect(resumed.summary.creates).toBe(1);
    expect(resumed.summary.errors).toBe(0);

    const originalCreate = payload.create.bind(payload);
    const createSpy = vi
      .spyOn(payload, 'create')
      .mockImplementationOnce(originalCreate)
      .mockRejectedValueOnce(new Error('Transient write error'));
    try {
      const retried = await runPayloadRecords(payload, {
        manifestId: 'inc-retry',
        sourceTimestamp: '2026-01-12T00:00:00Z',
        environment: 'local',
        dryRun: false,
        maxRetries: 1,
        records: [
          {
            sourceType: 'team',
            sourceId: 'inc-retried',
            collection: 'teams',
            data: { name: 'Team Inc Retried' },
          },
        ],
      });
      expect(retried.summary.creates).toBe(1);
      expect(retried.summary.errors).toBe(0);
    } finally {
      createSpy.mockRestore();
    }
  }, 30_000);
  it('imports bookings repeatably and merges RSVP appearance proxies without clearing manual links', async () => {
    const mappedPlayer = await payload.create({
      collection: 'players',
      overrideAccess: true,
      data: { name: 'Synthetic Player 234', status: 'historical' },
    });
    await payload.create({
      collection: 'source-records',
      overrideAccess: true,
      data: {
        sourceType: 'drupal-user-player',
        sourceId: '9423401',
        targetCollection: 'players',
        targetId: String(mappedPlayer.id),
        importRun: 'fixture-234-player',
      },
    });
    const playerId = mappedPlayer.id;
    const manualPlayer = await payload.create({
      collection: 'players',
      overrideAccess: true,
      data: { name: 'Manual Appearance Player 234', status: 'historical' },
    });
    const matchRecord: ImportRecord = {
      sourceType: 'match',
      sourceId: '9234001',
      collection: 'matches',
      data: {
        title: 'Synthetic RSVP match',
        date: '2025-01-15T00:00:00.000Z',
        status: 'played',
      },
    };
    const matchImport = await applyPayloadRecord(
      payload,
      matchRecord,
      '234-match',
      false,
    );
    const matchId = Number(
      (
        await payload.find({
          collection: 'source-records',
          where: {
            and: [
              { sourceType: { equals: 'match' } },
              { sourceId: { equals: '9234001' } },
            ],
          },
          depth: 0,
          overrideAccess: true,
        })
      ).docs[0]?.targetId,
    );
    await payload.update({
      collection: 'matches',
      id: matchId,
      overrideAccess: true,
      data: { appearances: [manualPlayer.id] },
    });
    const appearanceRecord: ImportRecord = {
      sourceType: 'match',
      sourceId: '9234001',
      collection: 'matches',
      data: {},
      requireExistingMapping: true,
      additiveAppearances: true,
      references: [
        {
          field: 'appearances',
          sourceType: 'drupal-user-player',
          sourceId: '9423401',
          targetCollection: 'players',
        },
      ],
    };
    const appearanceDryRun = await runPayloadRecords(payload, {
      manifestId: '234-appearance-dry-run',
      sourceTimestamp: '2026-02-01T00:00:00Z',
      environment: 'local',
      dryRun: true,
      detectMissing: true,
      records: [appearanceRecord],
    });
    const matchAfterDryRun = await payload.findByID({
      collection: 'matches',
      id: matchId,
      depth: 0,
      overrideAccess: true,
    });
    const dryRunLinks = (
      matchAfterDryRun.appearances as (number | { id: number })[]
    ).map((value) => (typeof value === 'number' ? value : value.id));
    const appearanceImport = await runPayloadRecords(payload, {
      manifestId: '234-appearance',
      sourceTimestamp: '2026-02-01T00:00:00Z',
      environment: 'local',
      dryRun: false,
      detectMissing: true,
      records: [appearanceRecord],
    });
    const appearanceRepeat = await runPayloadRecords(payload, {
      manifestId: '234-appearance-repeat',
      sourceTimestamp: '2026-02-01T00:00:00Z',
      environment: 'local',
      dryRun: false,
      detectMissing: true,
      records: [appearanceRecord],
    });
    const match = await payload.findByID({
      collection: 'matches',
      id: matchId,
      depth: 0,
      overrideAccess: true,
    });
    const linked = (match.appearances as (number | { id: number })[]).map(
      (value) => (typeof value === 'number' ? value : value.id),
    );
    expect(matchImport.action).toBe('create');
    expect(appearanceDryRun.summary.updates).toBe(1);
    expect(dryRunLinks).toEqual([manualPlayer.id]);
    expect(appearanceImport.summary.updates).toBe(1);
    expect(appearanceImport.summary.missingFromSource).toEqual([]);
    expect(appearanceRepeat.summary.unchanged).toBe(1);
    expect(linked).toEqual(expect.arrayContaining([playerId, manualPlayer.id]));

    const unresolvedAppearance = await runPayloadRecords(payload, {
      manifestId: '234-appearance-unresolved',
      sourceTimestamp: '2026-02-01T00:00:00Z',
      environment: 'local',
      dryRun: false,
      records: [
        {
          ...appearanceRecord,
          references: [
            {
              field: 'appearances',
              sourceType: 'drupal-user-player',
              sourceId: '999234',
              targetCollection: 'players',
            },
          ],
        },
      ],
    });
    expect(unresolvedAppearance.summary.unchanged).toBe(1);
    expect(unresolvedAppearance.summary.unresolvedReferences).toBe(1);

    const partiallyLinkedPlayer = await payload.create({
      collection: 'players',
      overrideAccess: true,
      data: { name: 'Synthetic Resume Player 234', status: 'historical' },
    });
    await payload.create({
      collection: 'source-records',
      overrideAccess: true,
      data: {
        sourceType: 'drupal-user-player',
        sourceId: '9423402',
        targetCollection: 'players',
        targetId: String(partiallyLinkedPlayer.id),
        importRun: 'fixture-234-resume-player',
      },
    });
    const partialAppearanceRecord: ImportRecord = {
      ...appearanceRecord,
      references: [
        {
          field: 'appearances',
          sourceType: 'drupal-user-player',
          sourceId: '9423402',
          targetCollection: 'players',
        },
        {
          field: 'appearances',
          sourceType: 'drupal-user-player',
          sourceId: '9423403',
          targetCollection: 'players',
        },
      ],
    };
    const interruptionRecord: ImportRecord = {
      sourceType: 'team',
      sourceId: '234-resume-interruption',
      collection: 'teams',
      data: { name: '' },
    };
    const interruptedRun = await runPayloadRecords(payload, {
      manifestId: '234-appearance-resume',
      sourceTimestamp: '2026-02-01T00:00:00Z',
      environment: 'local',
      dryRun: false,
      continueOnError: true,
      records: [partialAppearanceRecord, interruptionRecord],
    });
    const interruptedMatch = await payload.findByID({
      collection: 'matches',
      id: matchId,
      depth: 0,
      overrideAccess: true,
    });
    const interruptedLinks = (
      interruptedMatch.appearances as (number | { id: number })[]
    ).map((value) => (typeof value === 'number' ? value : value.id));
    expect(interruptedRun.summary.errors).toBe(1);
    expect(interruptedRun.summary.unresolvedReferences).toBe(1);
    expect(interruptedRun.summary.unresolved).toEqual([
      {
        sourceType: 'match',
        sourceId: '9234001',
        field: 'appearances',
        targetType: 'drupal-user-player',
        targetId: '9423403',
      },
    ]);
    expect(interruptedRun.summary.processedKeys).not.toContain(
      JSON.stringify(['match', '9234001', 'appearances']),
    );
    expect(interruptedLinks).toContain(partiallyLinkedPlayer.id);

    const resumedPlayer = await payload.create({
      collection: 'players',
      overrideAccess: true,
      data: { name: 'Synthetic Resolved Player 234', status: 'historical' },
    });
    await payload.create({
      collection: 'source-records',
      overrideAccess: true,
      data: {
        sourceType: 'drupal-user-player',
        sourceId: '9423403',
        targetCollection: 'players',
        targetId: String(resumedPlayer.id),
        importRun: 'fixture-234-resume-player',
      },
    });
    const resumedRun = await runPayloadRecords(payload, {
      manifestId: '234-appearance-resume',
      sourceTimestamp: '2026-02-01T00:00:00Z',
      environment: 'local',
      dryRun: false,
      resumeRunId: interruptedRun.runId,
      records: [
        partialAppearanceRecord,
        { ...interruptionRecord, data: { name: 'Synthetic Recovered Team' } },
      ],
    });
    const resumedMatch = await payload.findByID({
      collection: 'matches',
      id: matchId,
      depth: 0,
      overrideAccess: true,
    });
    const resumedLinks = (
      resumedMatch.appearances as (number | { id: number })[]
    ).map((value) => (typeof value === 'number' ? value : value.id));
    expect(resumedRun.summary.resumedSkipped).toBe(0);
    expect(resumedRun.summary.unresolvedReferences).toBe(0);
    expect(resumedRun.summary.unresolved).toEqual([]);
    expect(resumedRun.summary.processedKeys).toContain(
      JSON.stringify(['match', '9234001', 'appearances']),
    );
    expect(resumedLinks).toEqual(
      expect.arrayContaining([partiallyLinkedPlayer.id, resumedPlayer.id]),
    );

    const skippedUnmapped = await runPayloadRecords(payload, {
      manifestId: '234-appearance-unmapped',
      sourceTimestamp: '2026-02-01T00:00:00Z',
      environment: 'local',
      dryRun: false,
      records: [{ ...appearanceRecord, sourceId: '9234002' }],
    });
    expect(skippedUnmapped.summary.skipped).toBe(1);
    expect(skippedUnmapped.summary.reviews).toEqual([
      {
        sourceType: 'match',
        sourceId: '9234002',
        reason: 'missing_existing_match_mapping',
      },
    ]);
    expect(
      (
        await payload.find({
          collection: 'source-records',
          where: {
            and: [
              { sourceType: { equals: 'match' } },
              { sourceId: { equals: '9234002' } },
            ],
          },
          depth: 0,
          overrideAccess: true,
        })
      ).totalDocs,
    ).toBe(0);

    const booking: ImportRecord = {
      sourceType: 'booking',
      sourceId: '234500',
      collection: 'bookings',
      data: {
        date: '2025-01-15T00:00:00.000Z',
        category: 'Lidgeld',
        amount: -12.5,
        status: 'paid',
      },
    };
    expect(
      (await applyPayloadRecord(payload, booking, '234-booking-dry', true))
        .action,
    ).toBe('create');
    expect(
      (
        await payload.find({
          collection: 'source-records',
          where: {
            and: [
              { sourceType: { equals: 'booking' } },
              { sourceId: { equals: '234500' } },
            ],
          },
          depth: 0,
          overrideAccess: true,
        })
      ).totalDocs,
    ).toBe(0);
    expect(
      (await applyPayloadRecord(payload, booking, '234-booking-apply', false))
        .action,
    ).toBe('create');
    expect(
      (await applyPayloadRecord(payload, booking, '234-booking-repeat', false))
        .action,
    ).toBe('unchanged');
    const bookingMapping = (
      await payload.find({
        collection: 'source-records',
        where: {
          and: [
            { sourceType: { equals: 'booking' } },
            { sourceId: { equals: '234500' } },
          ],
        },
        depth: 0,
        overrideAccess: true,
      })
    ).docs[0] as unknown as { targetId: string };
    const importedBooking = await payload.findByID({
      collection: 'bookings',
      id: bookingMapping.targetId,
      depth: 0,
      overrideAccess: true,
    });
    expect(importedBooking).toMatchObject({ amount: -12.5, status: 'paid' });
  }, 30_000);

  it('imports undated open payments repeatably and preserves source identity', async () => {
    const booking: ImportRecord = {
      sourceType: 'booking',
      sourceId: '234502',
      collection: 'bookings',
      data: {
        date: null,
        category: 'Lidgeld',
        amount: 45,
        status: 'confirmed',
      },
      references: [],
    };
    const dryRun = await runPayloadRecords(payload, {
      manifestId: '234-undated-booking-dry',
      sourceTimestamp: '2026-12-01T00:00:00Z',
      environment: 'local',
      dryRun: true,
      records: [booking],
    });
    expect(dryRun.summary.creates).toBe(1);

    const applied = await applyPayloadRecord(
      payload,
      booking,
      '234-undated-booking-apply',
      false,
    );
    const repeated = await applyPayloadRecord(
      payload,
      booking,
      '234-undated-booking-repeat',
      false,
    );
    expect(applied.action).toBe('create');
    expect(repeated.action).toBe('unchanged');
    const mapping = (
      await payload.find({
        collection: 'source-records',
        where: {
          and: [
            { sourceType: { equals: 'booking' } },
            { sourceId: { equals: '234502' } },
          ],
        },
        depth: 0,
        overrideAccess: true,
      })
    ).docs[0] as unknown as { targetId: string };
    const imported = await payload.findByID({
      collection: 'bookings',
      id: mapping.targetId,
      depth: 0,
      overrideAccess: true,
    });
    expect(imported).toMatchObject({ date: null, status: 'confirmed' });
    const db = (payload.db as unknown as { drizzle: unknown }).drizzle;
    await expect(
      rollbackBookingDate({ db: db as never, payload, req: {} as never }),
    ).rejects.toThrow('Cannot make booking dates required');
    expect(
      await payload.findByID({
        collection: 'bookings',
        id: mapping.targetId,
        depth: 0,
        overrideAccess: true,
      }),
    ).toMatchObject({ date: null, status: 'confirmed' });
  }, 30_000);

  it('allows absent booking links and privately retains supplied unresolved links', async () => {
    const beforeBookings = (await payload.count({ collection: 'bookings' }))
      .totalDocs;
    const options = {
      manifestId: '234-booking-optional-links',
      sourceTimestamp: '2026-12-01T00:00:00Z',
      environment: 'local',
      dryRun: true,
      records: [
        {
          sourceType: 'booking',
          sourceId: '234510',
          collection: 'bookings',
          data: {
            date: '2025-01-15T00:00:00.000Z',
            category: 'Lidgeld',
            amount: 20,
            status: 'paid',
          },
        },
        {
          sourceType: 'booking',
          sourceId: '234511',
          collection: 'bookings',
          data: {
            date: '2025-01-16T00:00:00.000Z',
            category: 'Lidgeld',
            amount: 25,
            status: 'paid',
          },
          references: [
            {
              field: 'player',
              sourceType: 'drupal-user-player',
              sourceId: '9001',
              targetCollection: 'players',
            },
            {
              field: 'match',
              sourceType: 'match',
              sourceId: '9002',
              targetCollection: 'matches',
            },
          ],
        },
      ] as ImportRecord[],
    };
    const result = await runPayloadRecords(payload, options);

    expect(result.summary).toMatchObject({
      seen: 2,
      creates: 1,
      skipped: 1,
      unresolvedReferences: 2,
      errors: 0,
    });
    expect(result.summary.unresolved).toEqual([
      {
        sourceType: 'booking',
        sourceId: '234511',
        field: 'player',
        targetType: 'drupal-user-player',
        targetId: '9001',
      },
      {
        sourceType: 'booking',
        sourceId: '234511',
        field: 'match',
        targetType: 'match',
        targetId: '9002',
      },
    ]);
    const persistedRun = (
      await payload.find({
        collection: 'import-runs',
        where: { runId: { equals: result.runId } },
        limit: 1,
        depth: 0,
        overrideAccess: true,
      })
    ).docs[0] as unknown as { summary: { unresolved: unknown[] } };
    expect(persistedRun.summary.unresolved).toEqual(result.summary.unresolved);
    expect((await payload.count({ collection: 'bookings' })).totalDocs).toBe(
      beforeBookings,
    );
    expect(
      (
        await payload.find({
          collection: 'source-records',
          where: { sourceType: { equals: 'booking' } },
          depth: 0,
          overrideAccess: true,
        })
      ).docs.some(
        (mapping) =>
          typeof mapping.sourceId === 'string' &&
          ['234510', '234511'].includes(mapping.sourceId),
      ),
    ).toBe(false);
  }, 30_000);
});
