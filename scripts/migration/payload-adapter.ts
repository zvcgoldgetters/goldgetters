/* eslint-disable functional/no-loop-statements, functional/immutable-data -- Resolve references sequentially in one transaction. */
import {
  commitTransaction,
  createLocalReq,
  initTransaction,
  killTransaction,
  type Payload,
  type PayloadRequest,
} from 'payload';

/** A source reference identifies a Payload relationship through source-records. */
export type SourceReference = {
  field: string;
  sourceType: string;
  sourceId: string;
  targetCollection: string;
};

export type ImportRecord = {
  sourceType: string;
  sourceId: string;
  sourceUpdatedAt?: string;
  collection: 'teams' | 'venues' | 'leagues' | 'seasons' | 'players';
  data: Record<string, unknown> & { name: string };
  references?: SourceReference[];
  reconcileTeams?: boolean;
};

/** Fail rather than report a dry run successful if its rollback fails. */
export async function rollbackDryRun(req: PayloadRequest): Promise<void> {
  if (!req.transactionID) {
    throw new Error('Dry-run transaction was lost');
  }
  const transactionID = await req.transactionID;
  await req.payload.db.rollbackTransaction(transactionID);
  delete req.transactionID;
}

export interface SourceMappingDoc {
  id: number | string;
  importRun?: string | null;
  sourceId: string;
  sourceType: string;
  sourceUpdatedAt?: string | null;
  targetCollection: string;
  targetId: string;
}

async function findMapping(
  payload: Payload,
  req: PayloadRequest,
  sourceType: string,
  sourceId: string,
): Promise<SourceMappingDoc | undefined> {
  const result = await payload.find({
    collection: 'source-records',
    where: {
      and: [
        { sourceType: { equals: sourceType } },
        { sourceId: { equals: sourceId } },
      ],
    },
    limit: 2,
    depth: 0,
    overrideAccess: true,
    req,
  });
  if (result.docs.length > 1) {
    throw new Error('Duplicate source mapping');
  }
  return result.docs[0] as SourceMappingDoc | undefined;
}

/** Fail closed unless every existing player belongs only to this UID namespace. */
export async function assertProjectionTargetSafe(
  payload: Payload,
  req: PayloadRequest,
): Promise<void> {
  const players = await payload.find({
    collection: 'players',
    pagination: false,
    depth: 0,
    overrideAccess: true,
    req,
  });
  const mappings = await payload.find({
    collection: 'source-records',
    where: { targetCollection: { equals: 'players' } },
    pagination: false,
    depth: 0,
    overrideAccess: true,
    req,
  });
  const ids = new Set(players.docs.map((player) => String(player.id)));
  const mapped = new Set<string>();
  for (const mapping of mappings.docs as SourceMappingDoc[]) {
    if (
      mapping.sourceType !== 'drupal-user-player' ||
      !Number.isSafeInteger(Number(mapping.sourceId)) ||
      Number(mapping.sourceId) <= 0 ||
      String(Number(mapping.sourceId)) !== mapping.sourceId ||
      !ids.has(mapping.targetId) ||
      mapped.has(mapping.targetId)
    ) {
      throw new Error(
        'Player target requires reconciliation before Drupal user import',
      );
    }
    mapped.add(mapping.targetId);
  }
  if (mapped.size !== ids.size) {
    throw new Error(
      'Player target requires reconciliation before Drupal user import',
    );
  }
}

/** Protect the reserved UID namespace even when callers bypass the JSON loader. */
export function assertImportIdentity(record: ImportRecord): void {
  if (
    record.sourceType === 'drupal-user-player' &&
    (record.collection !== 'players' ||
      !Number.isSafeInteger(Number(record.sourceId)) ||
      Number(record.sourceId) <= 0 ||
      String(Number(record.sourceId)) !== record.sourceId)
  ) {
    throw new Error('Invalid Drupal user player identity');
  }
}

/** A generic player import must never run after any projection mappings exist. */
export async function assertGenericPlayerTargetSafe(
  payload: Payload,
  req: PayloadRequest,
): Promise<void> {
  const projection = await payload.find({
    collection: 'source-records',
    where: { sourceType: { equals: 'drupal-user-player' } },
    limit: 1,
    depth: 0,
    overrideAccess: true,
    req,
  });
  if (projection.docs.length > 0) {
    throw new Error('Cannot mix player import namespaces');
  }
}

async function guardProjectionRecord(
  payload: Payload,
  req: PayloadRequest,
  record: ImportRecord,
): Promise<void> {
  assertImportIdentity(record);
  if (record.reconcileTeams && record.collection !== 'seasons') {
    throw new Error('Invalid season team reconciliation');
  }
  if (record.collection === 'players') {
    if (record.sourceType === 'drupal-user-player') {
      await assertProjectionTargetSafe(payload, req);
    } else {
      await assertGenericPlayerTargetSafe(payload, req);
    }
  }
}

async function resolveReferences(
  payload: Payload,
  req: PayloadRequest,
  record: ImportRecord,
) {
  const data: Record<string, unknown> = { ...record.data };
  const unresolved: SourceReference[] = [];
  const seasonTeams: number[] = [];
  for (const reference of record.references ?? []) {
    const referenceMapping = await findMapping(
      payload,
      req,
      reference.sourceType,
      reference.sourceId,
    );
    if (
      !referenceMapping ||
      referenceMapping.targetCollection !== reference.targetCollection
    ) {
      unresolved.push(reference);
    } else {
      const id = Number(referenceMapping.targetId);
      if (!Number.isSafeInteger(id) || id <= 0) {
        throw new Error('Invalid mapped target ID');
      }
      const target = await payload.find({
        collection: reference.targetCollection as ImportRecord['collection'],
        where: { id: { equals: id } },
        limit: 1,
        depth: 0,
        req,
        overrideAccess: true,
      });
      if (target.docs.length === 0) {
        unresolved.push(reference);
      } else {
        if (record.collection === 'seasons' && reference.field === 'teams') {
          if (seasonTeams.includes(id)) {
            throw new Error('Duplicate mapped season team');
          }
          seasonTeams.push(id);
        } else {
          data[reference.field] = id;
        }
      }
    }
  }
  if (record.reconcileTeams || seasonTeams.length) {
    data.teams = seasonTeams;
  }
  return { data, unresolved };
}

async function targetUnchanged(
  payload: Payload,
  req: PayloadRequest,
  record: ImportRecord,
  mapping: NonNullable<Awaited<ReturnType<typeof findMapping>>>,
  data: Record<string, unknown>,
) {
  const current = await payload.findByID({
    collection: record.collection,
    id: mapping.targetId,
    depth: 0,
    req,
    overrideAccess: true,
  });
  return (
    (mapping.sourceUpdatedAt ?? undefined) === record.sourceUpdatedAt &&
    Object.entries(data).every(
      ([key, value]) =>
        JSON.stringify((current as unknown as Record<string, unknown>)[key]) ===
        JSON.stringify(value),
    )
  );
}

async function finishOwnedTransaction(
  req: PayloadRequest,
  sharedReq: PayloadRequest | undefined,
  dryRun: boolean,
) {
  if (!sharedReq) {
    if (dryRun) {
      await rollbackDryRun(req);
    } else {
      await commitTransaction(req);
    }
  }
}

async function transactionRequest(
  payload: Payload,
  sharedReq?: PayloadRequest,
) {
  const req = sharedReq ?? (await createLocalReq({}, payload));
  if (
    (!sharedReq && !(await initTransaction(req))) ||
    (sharedReq && !req.transactionID)
  ) {
    throw new Error('A database transaction is required');
  }
  return req;
}

async function verifyCommittedMapping(
  payload: Payload,
  record: ImportRecord,
  targetId: string,
  runId: string,
) {
  const verified = await findMapping(
    payload,
    await createLocalReq({}, payload),
    record.sourceType,
    record.sourceId,
  );
  if (
    !verified ||
    verified.targetId !== targetId ||
    verified.importRun !== runId
  ) {
    throw new Error('Could not verify committed source mapping');
  }
}

async function reconcileSeasonTeams(
  payload: Payload,
  req: PayloadRequest,
  record: ImportRecord,
  mapping: Awaited<ReturnType<typeof findMapping>>,
  resolved: Awaited<ReturnType<typeof resolveReferences>>,
) {
  if (
    !mapping ||
    resolved.unresolved.length > 0 ||
    record.collection !== 'seasons' ||
    !Array.isArray(resolved.data.teams)
  ) {
    return { data: resolved.data, retainedTeams: 0 };
  }
  const current = await payload.findByID({
    collection: 'seasons',
    id: mapping.targetId,
    depth: 0,
    req,
    overrideAccess: true,
  });
  const prior = ((current.teams ?? []) as (number | { id: number })[]).map(
    (item) => (typeof item === 'object' ? item.id : item),
  );
  const imported = resolved.data.teams as number[];
  const extras = prior.filter((id) => !imported.includes(id));
  return {
    data: { ...resolved.data, teams: [...imported, ...extras] },
    retainedTeams: extras.length,
  };
}

async function upsertRecordAndMapping(
  payload: Payload,
  req: PayloadRequest,
  record: ImportRecord,
  mapping: Awaited<ReturnType<typeof findMapping>>,
  data: Record<string, unknown>,
  runId: string,
) {
  const collection = record.collection;
  const target = mapping
    ? await payload.update({
        collection,
        id: mapping.targetId,
        data,
        req,
        overrideAccess: true,
      })
    : await payload.create({
        collection,
        data: data as never,
        req,
        overrideAccess: true,
      });
  const mappingData = {
    sourceId: record.sourceId,
    sourceType: record.sourceType,
    sourceUpdatedAt: record.sourceUpdatedAt,
    targetCollection: collection,
    targetId: String(target.id),
    importRun: runId,
  };
  if (mapping) {
    await payload.update({
      collection: 'source-records',
      id: mapping.id,
      data: mappingData,
      req,
      overrideAccess: true,
    });
  } else {
    await payload.create({
      collection: 'source-records',
      data: mappingData,
      req,
      overrideAccess: true,
    });
  }
  return target;
}

/** Apply one source record and its mapping in the same database transaction. */
export async function applyPayloadRecord(
  payload: Payload,
  record: ImportRecord,
  runId: string,
  dryRun: boolean,
  sharedReq?: PayloadRequest,
  beforeCommit?: (
    req: PayloadRequest,
    action: 'create' | 'update',
    retainedTeams: number,
  ) => Promise<void>,
) {
  const req = await transactionRequest(payload, sharedReq);
  try {
    await guardProjectionRecord(payload, req, record);
    const mapping = await findMapping(
      payload,
      req,
      record.sourceType,
      record.sourceId,
    );
    if (mapping && mapping.targetCollection !== record.collection) {
      throw new Error('Source mapping points to a different target collection');
    }
    const resolved = await resolveReferences(payload, req, record);
    const { unresolved } = resolved;
    const { data, retainedTeams } = await reconcileSeasonTeams(
      payload,
      req,
      record,
      mapping,
      resolved,
    );
    if (
      mapping &&
      unresolved.length === 0 &&
      (await targetUnchanged(payload, req, record, mapping, data))
    ) {
      if (!sharedReq) {
        await killTransaction(req);
      }
      return { action: 'unchanged', unresolved, retainedTeams } as const;
    }
    if (unresolved.length) {
      if (!sharedReq) {
        await killTransaction(req);
      }
      return { action: 'skipped', unresolved, retainedTeams } as const;
    }
    const target = await upsertRecordAndMapping(
      payload,
      req,
      record,
      mapping,
      data,
      runId,
    );
    if (beforeCommit && !dryRun) {
      await beforeCommit(req, mapping ? 'update' : 'create', retainedTeams);
    }
    await finishOwnedTransaction(req, sharedReq, dryRun);
    if (!sharedReq && !dryRun) {
      await verifyCommittedMapping(payload, record, String(target.id), runId);
    }
    return {
      action: mapping ? 'update' : 'create',
      unresolved,
      retainedTeams,
    } as const;
  } catch (error) {
    if (!sharedReq) {
      await killTransaction(req);
    }
    throw error;
  }
}
