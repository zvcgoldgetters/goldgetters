// @vitest-environment node
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { getPayload } from 'payload';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { runPayloadRecords } from './payload-run';

const dir = mkdtempSync(join(tmpdir(), 'match-events-import-test-'));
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

it('imports match events idempotently and handles missing match/player mappings', async () => {
  const baseImport = await runPayloadRecords(payload, {
    environment: 'staging',
    manifestId: 'manifest-1',
    sourceTimestamp: '2026-12-10T00:00:00Z',
    dryRun: false,
    records: [
      {
        collection: 'players',
        sourceType: 'drupal-user-player',
        sourceId: '14',
        data: { name: 'Speler 14', status: 'active' },
        references: [],
      },
      {
        collection: 'players',
        sourceType: 'drupal-user-player',
        sourceId: '19',
        data: { name: 'Speler 19', status: 'active' },
        references: [],
      },
      {
        collection: 'matches',
        sourceType: 'match',
        sourceId: '259',
        data: {
          title: 'Test Match',
          date: '2026-10-10T20:00:00.000Z',
          status: 'played',
          homeScore: 2,
          awayScore: 1,
        },
        references: [],
      },
    ],
  });
  expect(baseImport.summary.errors).toBe(0);
  expect(baseImport.summary.creates).toBe(3);

  const eventsRecord = {
    collection: 'matches' as const,
    sourceType: 'match',
    sourceId: '259',
    requireExistingMapping: true,
    replaceMatchEvents: true,
    data: {
      events: [
        { eventType: 'goal', ownGoal: 'none' },
        {
          eventType: 'goal',
          ownGoal: 'none',
          minute: 48,
          playerSourceId: '14',
          assistPlayerSourceId: '19',
        },
        { eventType: 'goal', ownGoal: 'goldgetters', minute: 50 },
        {
          eventType: 'goal',
          ownGoal: 'opponent',
          minute: 52,
          assistPlayerSourceId: '19',
        },
        {
          eventType: 'yellow-card',
          ownGoal: 'none',
          minute: 55,
          playerSourceId: '14',
        },
        {
          eventType: 'red-card',
          ownGoal: 'none',
          minute: 60,
          playerSourceId: '999',
        },
      ],
    },
    references: [],
  };

  const firstApply = await runPayloadRecords(payload, {
    environment: 'staging',
    manifestId: 'manifest-2',
    sourceTimestamp: '2026-12-10T00:00:00Z',
    dryRun: false,
    records: [
      eventsRecord,
      {
        ...eventsRecord,
        sourceId: '9999',
      },
    ],
  });

  expect(firstApply.summary.errors).toBe(0);
  expect(firstApply.summary.updates).toBe(1);
  expect(firstApply.summary.skipped).toBe(1);
  expect(firstApply.summary.unresolvedReferences).toBe(1);

  const matches = await payload.find({
    collection: 'matches',
    limit: 1,
    depth: 0,
    overrideAccess: true,
  });
  const events = (matches.docs[0]?.events ?? []) as {
    eventType?: string;
    ownGoal?: string;
    minute?: number | null;
    player?: number | null;
    assistPlayer?: number | null;
  }[];
  expect(events).toHaveLength(6);
  expect(events[1]).toMatchObject({
    eventType: 'goal',
    ownGoal: 'none',
    minute: 48,
  });
  expect(events[1]?.player).toBeTypeOf('number');
  expect(events[1]?.assistPlayer).toBeTypeOf('number');
  const redCardIndex = 5;
  expect(events[redCardIndex]).toMatchObject({
    eventType: 'red-card',
    ownGoal: 'none',
    minute: 60,
    player: null,
  });

  const secondApply = await runPayloadRecords(payload, {
    environment: 'staging',
    manifestId: 'manifest-3',
    sourceTimestamp: '2026-12-10T00:00:00Z',
    dryRun: false,
    records: [eventsRecord],
  });
  expect(secondApply.summary.errors).toBe(0);
  expect(secondApply.summary.updates).toBe(0);
  expect(secondApply.summary.unchanged).toBe(1);
});
