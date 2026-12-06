// @vitest-environment node
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { getPayload } from 'payload';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { down as rollbackImportRuns } from '../../migrations/20261205_220038_import_runs_generated';
import { applyPayloadRecord } from './payload-adapter';
import { runPayloadRecords } from './payload-run';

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
});
