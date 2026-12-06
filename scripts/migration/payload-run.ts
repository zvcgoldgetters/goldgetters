/* eslint-disable functional/no-loop-statements, functional/no-let -- Run sequential transactions and persist progress after each. */
import { randomUUID } from 'node:crypto';
import {
  createLocalReq,
  initTransaction,
  killTransaction,
  type Payload,
  type PayloadRequest,
} from 'payload';
import {
  applyPayloadRecord,
  assertProjectionTargetSafe,
  assertGenericPlayerTargetSafe,
  assertImportIdentity,
  rollbackDryRun,
  type ImportRecord,
} from './payload-adapter';

type Counts = {
  seen: number;
  creates: number;
  updates: number;
  unchanged: number;
  skipped: number;
  unresolvedReferences: number;
  retainedTeamLinks: number;
  linkedPlayers: number;
  preservedPlayerLinks: number;
};
type Summary = Counts & {
  importerVersion: string;
  sourceTimestamp: string;
  errors: number;
  byCollection: Record<string, Counts>;
  retainedSeasons: { sourceType: string; sourceId: string; count: number }[];
  reviews: { sourceType: string; sourceId: string; reason: string }[];
  unresolved: {
    sourceType: string;
    sourceId: string;
    field: string;
    targetType: string;
    targetId: string;
  }[];
};

function addResult(
  summary: Summary,
  record: ImportRecord,
  result: Awaited<ReturnType<typeof applyPayloadRecord>>,
): Summary {
  const delta = {
    seen: 1,
    creates: Number(result.action === 'create'),
    updates: Number(result.action === 'update'),
    unchanged: Number(result.action === 'unchanged'),
    skipped: Number(result.action === 'skipped'),
    unresolvedReferences: result.unresolved.length,
    retainedTeamLinks: result.retainedTeams,
    linkedPlayers: result.linkedPlayers,
    preservedPlayerLinks: result.preservedPlayerLinks,
  };
  const previous = summary.byCollection[record.collection] ?? {
    seen: 0,
    creates: 0,
    updates: 0,
    unchanged: 0,
    skipped: 0,
    unresolvedReferences: 0,
    retainedTeamLinks: 0,
    linkedPlayers: 0,
    preservedPlayerLinks: 0,
  };
  return {
    ...summary,
    seen: summary.seen + delta.seen,
    creates: summary.creates + delta.creates,
    updates: summary.updates + delta.updates,
    unchanged: summary.unchanged + delta.unchanged,
    skipped: summary.skipped + delta.skipped,
    unresolvedReferences:
      summary.unresolvedReferences + delta.unresolvedReferences,
    retainedTeamLinks: summary.retainedTeamLinks + delta.retainedTeamLinks,
    linkedPlayers: summary.linkedPlayers + delta.linkedPlayers,
    preservedPlayerLinks:
      summary.preservedPlayerLinks + delta.preservedPlayerLinks,
    byCollection: {
      ...summary.byCollection,
      [record.collection]: {
        seen: previous.seen + delta.seen,
        creates: previous.creates + delta.creates,
        updates: previous.updates + delta.updates,
        unchanged: previous.unchanged + delta.unchanged,
        skipped: previous.skipped + delta.skipped,
        unresolvedReferences:
          previous.unresolvedReferences + delta.unresolvedReferences,
        retainedTeamLinks: previous.retainedTeamLinks + delta.retainedTeamLinks,
        linkedPlayers: previous.linkedPlayers + delta.linkedPlayers,
        preservedPlayerLinks:
          previous.preservedPlayerLinks + delta.preservedPlayerLinks,
      },
    },
    retainedSeasons:
      result.retainedTeams > 0
        ? [
            ...summary.retainedSeasons,
            {
              sourceType: record.sourceType,
              sourceId: record.sourceId,
              count: result.retainedTeams,
            },
          ]
        : summary.retainedSeasons,
    reviews: [
      ...summary.reviews,
      ...(result.reviewReason !== undefined
        ? [
            {
              sourceType: record.sourceType,
              sourceId: record.sourceId,
              reason: result.reviewReason,
            },
          ]
        : []),
    ],
    unresolved: [
      ...summary.unresolved,
      ...result.unresolved.map((reference) => ({
        sourceType: record.sourceType,
        sourceId: record.sourceId,
        field: reference.field,
        targetType: reference.sourceType,
        targetId: reference.sourceId,
      })),
    ],
  };
}

/** Verify player namespace isolation before starting record writes. */
async function preflightPlayerNamespaces(
  payload: Payload,
  records: ImportRecord[],
  dryRunReq?: PayloadRequest,
): Promise<void> {
  const hasGenericPlayer = records.some(
    (record) =>
      record.collection === 'players' &&
      record.sourceType !== 'drupal-user-player',
  );
  const hasProjectionPlayer = records.some(
    (record) =>
      record.collection === 'players' &&
      record.sourceType === 'drupal-user-player',
  );
  if (hasGenericPlayer && hasProjectionPlayer) {
    throw new Error('Cannot mix player import namespaces in one run');
  }
  if (!hasGenericPlayer && !hasProjectionPlayer) {
    return;
  }
  const preflightReq = dryRunReq ?? (await createLocalReq({}, payload));
  if (!dryRunReq && !(await initTransaction(preflightReq))) {
    throw new Error('A database transaction is required');
  }
  try {
    if (hasProjectionPlayer) {
      await assertProjectionTargetSafe(payload, preflightReq);
    } else {
      await assertGenericPlayerTargetSafe(payload, preflightReq);
    }
  } finally {
    if (!dryRunReq) {
      await killTransaction(preflightReq);
    }
  }
}

/** Record each run separately; interrupted runs remain visible as running. */
export async function runPayloadRecords(
  payload: Payload,
  options: {
    manifestId: string;
    sourceTimestamp: string;
    environment: string;
    dryRun: boolean;
    records: ImportRecord[];
  },
) {
  const runId = randomUUID();
  let summary: Summary = {
    importerVersion: '1',
    sourceTimestamp: options.sourceTimestamp,
    errors: 0,
    seen: 0,
    creates: 0,
    updates: 0,
    unchanged: 0,
    skipped: 0,
    unresolvedReferences: 0,
    retainedTeamLinks: 0,
    linkedPlayers: 0,
    preservedPlayerLinks: 0,
    byCollection: {},
    retainedSeasons: [],
    reviews: [],
    unresolved: [],
  };
  const run = await payload.create({
    collection: 'import-runs',
    overrideAccess: true,
    data: {
      runId,
      manifestId: options.manifestId,
      environment: options.environment,
      dryRun: options.dryRun,
      status: 'running',
      startedAt: new Date().toISOString(),
      summary,
    },
  });
  let dryRunReq: PayloadRequest | undefined;
  try {
    if (options.dryRun) {
      dryRunReq = await createLocalReq({}, payload);
      if (!(await initTransaction(dryRunReq))) {
        throw new Error('A database transaction is required');
      }
    }
    for (const record of options.records) {
      assertImportIdentity(record);
    }
    await preflightPlayerNamespaces(payload, options.records, dryRunReq);
    for (const record of options.records) {
      let savedWithRecord = false;
      const result = await applyPayloadRecord(
        payload,
        record,
        runId,
        false,
        dryRunReq,
        options.dryRun
          ? undefined
          : async (req, action, details) => {
              const next = addResult(summary, record, {
                action,
                unresolved: [],
                retainedTeams: details.retainedTeams,
                linkedPlayers: details.linkedPlayers,
                preservedPlayerLinks: details.preservedPlayerLinks,
              });
              await payload.update({
                collection: 'import-runs',
                id: run.id,
                overrideAccess: true,
                req,
                data: { summary: next },
              });
              savedWithRecord = true;
            },
      );
      summary = addResult(summary, record, result);
      if (!options.dryRun && !savedWithRecord) {
        await payload.update({
          collection: 'import-runs',
          id: run.id,
          overrideAccess: true,
          data: { summary },
        });
      }
    }
    if (dryRunReq) {
      await rollbackDryRun(dryRunReq);
      dryRunReq = undefined;
    }
    await payload.update({
      collection: 'import-runs',
      id: run.id,
      overrideAccess: true,
      data: {
        status: 'completed',
        finishedAt: new Date().toISOString(),
        summary,
      },
    });
    return { runId, summary };
  } catch (error) {
    if (dryRunReq) {
      await killTransaction(dryRunReq);
    }
    const persisted = (await payload.findByID({
      collection: 'import-runs',
      id: run.id,
      overrideAccess: true,
    })) as { summary?: unknown };
    const lastSummary =
      persisted.summary &&
      typeof persisted.summary === 'object' &&
      !Array.isArray(persisted.summary)
        ? (persisted.summary as Record<string, unknown>)
        : summary;
    await payload.update({
      collection: 'import-runs',
      id: run.id,
      overrideAccess: true,
      data: {
        status: 'failed',
        finishedAt: new Date().toISOString(),
        summary: { ...lastSummary, errors: summary.errors + 1 },
      },
    });
    throw error;
  }
}
