/* eslint-disable functional/no-loop-statements, functional/immutable-data, functional/no-let -- Run sequential transactions and persist progress after each. */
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

type MissingSourceEntry = {
  sourceType: string;
  sourceId: string;
  targetCollection: string;
  targetId: string;
};

type RecordErrorEntry = {
  sourceType: string;
  sourceId: string;
  message: string;
};

type Summary = Counts & {
  importerVersion: string;
  sourceTimestamp: string;
  watermarkApplied?: string;
  watermarkSkipped: number;
  resumedSkipped: number;
  errors: number;
  byCollection: Record<string, Counts>;
  retainedSeasons: { sourceType: string; sourceId: string; count: number }[];
  reviews: { sourceType: string; sourceId: string; reason: string }[];
  missingFromSource: MissingSourceEntry[];
  recordErrors: RecordErrorEntry[];
  processedKeys: string[];
  unresolved: {
    sourceType: string;
    sourceId: string;
    field: string;
    targetType: string;
    targetId: string;
  }[];
};

export type RunPayloadOptions = {
  manifestId: string;
  sourceTimestamp: string;
  environment: string;
  dryRun: boolean;
  records: ImportRecord[];
  detectMissing?: boolean;
  since?: string;
  useLastCompletedWatermark?: boolean;
  continueOnError?: boolean;
  maxRetries?: number;
  resumeRunId?: string;
};

function recordIdentityKey(
  record: Pick<ImportRecord, 'sourceType' | 'sourceId'> &
    Partial<Pick<ImportRecord, 'additiveAppearances'>>,
) {
  return JSON.stringify([
    record.sourceType,
    record.sourceId,
    ...(record.additiveAppearances ? ['appearances'] : []),
  ]);
}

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
  const isCurrentRecord = (reference: Summary['unresolved'][number]) =>
    reference.sourceType === record.sourceType &&
    reference.sourceId === record.sourceId;
  const priorUnresolved = summary.unresolved.filter(isCurrentRecord);
  const remainingUnresolved = summary.unresolved.filter(
    (reference) => !isCurrentRecord(reference),
  );
  const nextUnresolved = [
    ...remainingUnresolved,
    ...result.unresolved.map((reference) => ({
      sourceType: record.sourceType,
      sourceId: record.sourceId,
      field: reference.field,
      targetType: reference.sourceType,
      targetId: reference.sourceId,
    })),
  ];
  const priorCollectionUnresolved = priorUnresolved.length;
  return {
    ...summary,
    seen: summary.seen + delta.seen,
    creates: summary.creates + delta.creates,
    updates: summary.updates + delta.updates,
    unchanged: summary.unchanged + delta.unchanged,
    skipped: summary.skipped + delta.skipped,
    unresolvedReferences:
      summary.unresolvedReferences -
      priorUnresolved.length +
      delta.unresolvedReferences,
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
          previous.unresolvedReferences -
          priorCollectionUnresolved +
          delta.unresolvedReferences,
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
    processedKeys: result.unresolved.length
      ? summary.processedKeys.filter((key) => key !== recordIdentityKey(record))
      : [...summary.processedKeys, recordIdentityKey(record)],
    unresolved: nextUnresolved,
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

async function resolveWatermark(
  payload: Payload,
  options: RunPayloadOptions,
  dryRunReq?: PayloadRequest,
): Promise<string | undefined> {
  if (options.since !== undefined) {
    if (!Number.isFinite(Date.parse(options.since))) {
      throw new Error('Invalid watermark timestamp');
    }
    return options.since;
  }
  if (!options.useLastCompletedWatermark) {
    return undefined;
  }
  const previous = await payload.find({
    collection: 'import-runs',
    where: {
      and: [
        { status: { equals: 'completed' } },
        { dryRun: { equals: false } },
        { environment: { equals: options.environment } },
      ],
    },
    sort: '-finishedAt',
    limit: 1,
    depth: 0,
    req: dryRunReq,
    overrideAccess: true,
  });
  const doc = previous.docs.at(0) as
    { summary?: { sourceTimestamp?: unknown } } | undefined;
  const ts = doc?.summary?.sourceTimestamp;
  return typeof ts === 'string' && Number.isFinite(Date.parse(ts))
    ? ts
    : undefined;
}

async function resolveResumeKeys(
  payload: Payload,
  options: RunPayloadOptions,
): Promise<Set<string>> {
  if (!options.resumeRunId) {
    return new Set();
  }
  const found = await payload.find({
    collection: 'import-runs',
    where: { runId: { equals: options.resumeRunId } },
    limit: 1,
    depth: 0,
    overrideAccess: true,
  });
  const prior = found.docs.at(0) as
    | {
        manifestId?: unknown;
        environment?: unknown;
        dryRun?: unknown;
        status?: unknown;
        summary?: { processedKeys?: unknown };
      }
    | undefined;
  if (!prior) {
    throw new Error('Resume run not found');
  }
  if (
    prior.dryRun !== false ||
    prior.manifestId !== options.manifestId ||
    prior.environment !== options.environment ||
    (prior.status !== 'failed' && prior.status !== 'running')
  ) {
    throw new Error('Resume run is not eligible for this manifest');
  }
  const keys = prior.summary?.processedKeys;
  if (!Array.isArray(keys)) {
    return new Set();
  }
  return new Set(keys.filter((key): key is string => typeof key === 'string'));
}

function shouldSkipByWatermark(
  record: ImportRecord,
  watermarkMs: number | undefined,
): boolean {
  if (watermarkMs === undefined || !record.sourceUpdatedAt) {
    return false;
  }
  const updatedMs = Date.parse(record.sourceUpdatedAt);
  return Number.isFinite(updatedMs) && updatedMs <= watermarkMs;
}

async function detectMissingFromSource(
  payload: Payload,
  records: ImportRecord[],
  dryRunReq?: PayloadRequest,
): Promise<MissingSourceEntry[]> {
  const sourceRecords = records.filter((record) => !record.additiveAppearances);
  const coveredSourceTypes = [
    ...new Set(sourceRecords.map((record) => record.sourceType)),
  ];
  if (coveredSourceTypes.length === 0) {
    return [];
  }
  const presentKeys = new Set(sourceRecords.map(recordIdentityKey));
  const missing: MissingSourceEntry[] = [];
  let page = 1;
  let hasNextPage = true;
  while (hasNextPage) {
    const result = await payload.find({
      collection: 'source-records',
      where: { sourceType: { in: coveredSourceTypes } },
      limit: 500,
      page,
      depth: 0,
      req: dryRunReq,
      overrideAccess: true,
    });
    for (const raw of result.docs) {
      const doc = raw as unknown as {
        sourceType: string;
        sourceId: string;
        targetCollection: string;
        targetId: string;
      };
      if (
        !presentKeys.has(
          recordIdentityKey({
            sourceType: doc.sourceType,
            sourceId: doc.sourceId,
          }),
        )
      ) {
        missing.push({
          sourceType: doc.sourceType,
          sourceId: doc.sourceId,
          targetCollection: doc.targetCollection,
          targetId: doc.targetId,
        });
      }
    }
    hasNextPage = result.hasNextPage;
    page += 1;
  }
  return missing;
}

async function applyWithRetries(
  fn: () => Promise<Awaited<ReturnType<typeof applyPayloadRecord>>>,
  maxRetries: number,
  dryRun: boolean,
) {
  const attempts = dryRun ? 1 : maxRetries + 1;
  let lastError: unknown;
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      return await fn();
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError;
}

/** Record each run separately; interrupted runs remain visible as running. */
// eslint-disable-next-line complexity -- Coordinates incremental watermarks, resume state, retries, and atomic run tracking.
export async function runPayloadRecords(
  payload: Payload,
  options: RunPayloadOptions,
) {
  const maxRetries = options.maxRetries ?? 0;
  if (!Number.isSafeInteger(maxRetries) || maxRetries < 0) {
    throw new Error('Invalid maxRetries');
  }
  if (options.dryRun && options.continueOnError) {
    throw new Error('continueOnError is only supported on apply runs');
  }
  if (
    options.detectMissing &&
    (options.since || options.useLastCompletedWatermark)
  ) {
    throw new Error('Cannot combine detectMissing with incremental watermark');
  }
  const resumeKeys = await resolveResumeKeys(payload, options);
  const runId = randomUUID();
  let summary: Summary = {
    importerVersion: '1',
    sourceTimestamp: options.sourceTimestamp,
    watermarkSkipped: 0,
    resumedSkipped: 0,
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
    missingFromSource: [],
    recordErrors: [],
    processedKeys: [...resumeKeys],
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
    const watermarkApplied = await resolveWatermark(
      payload,
      options,
      dryRunReq,
    );
    const watermarkMs =
      watermarkApplied !== undefined ? Date.parse(watermarkApplied) : undefined;
    if (watermarkApplied !== undefined) {
      summary = { ...summary, watermarkApplied };
    }

    for (const record of options.records) {
      if (resumeKeys.has(recordIdentityKey(record))) {
        summary = { ...summary, resumedSkipped: summary.resumedSkipped + 1 };
        continue;
      }
      if (shouldSkipByWatermark(record, watermarkMs)) {
        summary = {
          ...summary,
          watermarkSkipped: summary.watermarkSkipped + 1,
          processedKeys: [...summary.processedKeys, recordIdentityKey(record)],
        };
        continue;
      }
      let savedWithRecord = false;
      try {
        const result = await applyWithRetries(
          () =>
            applyPayloadRecord(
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
                      unresolved: details.unresolved,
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
            ),
          maxRetries,
          options.dryRun,
        );
        summary = addResult(summary, record, result);
      } catch (error) {
        if (!options.continueOnError) {
          throw error;
        }
        summary = {
          ...summary,
          errors: summary.errors + 1,
          recordErrors: [
            ...summary.recordErrors,
            {
              sourceType: record.sourceType,
              sourceId: record.sourceId,
              message: error instanceof Error ? error.message : 'Unknown error',
            },
          ],
        };
      }
      if (!options.dryRun && !savedWithRecord) {
        await payload.update({
          collection: 'import-runs',
          id: run.id,
          overrideAccess: true,
          data: { summary },
        });
      }
    }

    if (options.detectMissing) {
      const missing = await detectMissingFromSource(
        payload,
        options.records,
        dryRunReq,
      );
      summary = {
        ...summary,
        missingFromSource: missing,
        reviews: [
          ...summary.reviews,
          ...missing.map((item) => ({
            sourceType: item.sourceType,
            sourceId: item.sourceId,
            reason: 'missing_from_source',
          })),
        ],
      };
    }

    if (dryRunReq) {
      await rollbackDryRun(dryRunReq);
      dryRunReq = undefined;
      summary = { ...summary, processedKeys: [] };
    }
    const finalStatus = summary.errors > 0 ? 'failed' : 'completed';
    await payload.update({
      collection: 'import-runs',
      id: run.id,
      overrideAccess: true,
      data: {
        status: finalStatus,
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
        summary: {
          ...lastSummary,
          ...(options.dryRun ? { processedKeys: [] } : {}),
          errors: summary.errors + 1,
        },
      },
    });
    throw error;
  }
}
