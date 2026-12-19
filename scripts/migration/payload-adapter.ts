/* eslint-disable functional/no-loop-statements, functional/immutable-data -- Resolve references sequentially in one transaction. */
import { randomBytes } from 'node:crypto';
import {
  commitTransaction,
  createLocalReq,
  initTransaction,
  killTransaction,
  type Payload,
  type PayloadRequest,
} from 'payload';
import { findRoleGrantForUser } from '../../payload/access/roleGrants';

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
  existingTargetId?: string;
  collection:
    | 'teams'
    | 'venues'
    | 'leagues'
    | 'seasons'
    | 'players'
    | 'users'
    | 'matches'
    | 'bookings'
    | 'previews'
    | 'reports'
    | 'news';
  data: Record<string, unknown> & { name?: string; title?: string };
  references?: SourceReference[];
  reconcileTeams?: boolean;
  requireExistingMapping?: boolean;
  additiveAppearances?: boolean;
  replaceMatchEvents?: boolean;
};

type MatchEventInput = {
  eventType: 'goal' | 'yellow-card' | 'red-card';
  ownGoal: 'none' | 'goldgetters' | 'opponent';
  minute?: number;
  playerSourceId?: string;
  assistPlayerSourceId?: string;
};

type ResolvedMatchEvent = {
  eventType: 'goal' | 'yellow-card' | 'red-card';
  ownGoal: 'none' | 'goldgetters' | 'opponent';
  minute?: number;
  player?: number;
  assistPlayer?: number;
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

async function findExistingAppearanceIds({
  payload,
  req,
  record,
}: {
  payload: Payload;
  req: PayloadRequest;
  record: ImportRecord;
}): Promise<number[] | undefined> {
  const mapping = await findMapping(
    payload,
    req,
    record.sourceType,
    record.sourceId,
  );
  if (!mapping) {
    return undefined;
  }
  const id = Number(mapping.targetId);
  if (!Number.isSafeInteger(id) || id <= 0) {
    throw new Error('Invalid mapped match ID');
  }
  const result = await payload.find({
    collection: 'matches',
    where: { id: { equals: id } },
    limit: 1,
    depth: 0,
    req,
    overrideAccess: true,
  });
  const match = result.docs[0];
  if (!match) {
    return undefined;
  }
  return ((match.appearances ?? []) as (number | { id: number })[]).map(
    (appearance) =>
      typeof appearance === 'object' ? appearance.id : appearance,
  );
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
function isPositiveCanonicalId(value: string): boolean {
  return (
    Number.isSafeInteger(Number(value)) &&
    Number(value) > 0 &&
    String(Number(value)) === value
  );
}

export function assertImportIdentity(record: ImportRecord): void {
  if (
    record.sourceType === 'drupal-user-player' &&
    (record.collection !== 'players' || !isPositiveCanonicalId(record.sourceId))
  ) {
    throw new Error('Invalid Drupal user player identity');
  }
  if (
    (record.sourceType === 'drupal-user' || record.collection === 'users') &&
    (record.sourceType !== 'drupal-user' ||
      record.collection !== 'users' ||
      !isPositiveCanonicalId(record.sourceId))
  ) {
    throw new Error('Invalid Drupal user identity');
  }
  if (
    record.collection === 'bookings' &&
    (record.sourceType !== 'booking' || !isPositiveCanonicalId(record.sourceId))
  ) {
    throw new Error('Invalid Drupal booking identity');
  }
  if (
    record.additiveAppearances &&
    (record.collection !== 'matches' ||
      record.sourceType !== 'match' ||
      !record.requireExistingMapping ||
      !isPositiveCanonicalId(record.sourceId))
  ) {
    throw new Error('Invalid match appearance identity');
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

async function resolveMatchEventReferences(
  payload: Payload,
  req: PayloadRequest,
  events: MatchEventInput[],
  unresolved: SourceReference[],
): Promise<ResolvedMatchEvent[]> {
  const playerCache = new Map<string, number | null>();
  const resolvePlayerId = async (
    sourceId: string,
    field: 'player' | 'assistPlayer',
  ): Promise<number | undefined> => {
    if (playerCache.has(sourceId)) {
      const cached = playerCache.get(sourceId) ?? null;
      if (cached === null) {
        unresolved.push({
          field,
          sourceType: 'drupal-user-player',
          sourceId,
          targetCollection: 'players',
        });
        return undefined;
      }
      return cached;
    }
    const refMapping = await findMapping(
      payload,
      req,
      'drupal-user-player',
      sourceId,
    );
    if (!refMapping || refMapping.targetCollection !== 'players') {
      playerCache.set(sourceId, null);
      unresolved.push({
        field,
        sourceType: 'drupal-user-player',
        sourceId,
        targetCollection: 'players',
      });
      return undefined;
    }
    const id = Number(refMapping.targetId);
    if (!Number.isSafeInteger(id) || id <= 0) {
      throw new Error('Invalid mapped target ID');
    }
    const target = await payload.find({
      collection: 'players',
      where: { id: { equals: id } },
      limit: 1,
      depth: 0,
      req,
      overrideAccess: true,
    });
    if (target.docs.length === 0) {
      playerCache.set(sourceId, null);
      unresolved.push({
        field,
        sourceType: 'drupal-user-player',
        sourceId,
        targetCollection: 'players',
      });
      return undefined;
    }
    playerCache.set(sourceId, id);
    return id;
  };

  const resolvedEvents: ResolvedMatchEvent[] = [];
  for (const rawEvent of events) {
    const playerId = rawEvent.playerSourceId
      ? await resolvePlayerId(rawEvent.playerSourceId, 'player')
      : undefined;
    const assistPlayerId = rawEvent.assistPlayerSourceId
      ? await resolvePlayerId(rawEvent.assistPlayerSourceId, 'assistPlayer')
      : undefined;
    resolvedEvents.push({
      eventType: rawEvent.eventType,
      ownGoal: rawEvent.ownGoal,
      ...(rawEvent.minute === undefined ? {} : { minute: rawEvent.minute }),
      ...(playerId === undefined ? {} : { player: playerId }),
      ...(assistPlayerId === undefined ? {} : { assistPlayer: assistPlayerId }),
    });
  }
  return resolvedEvents;
}

async function resolveReferences(
  payload: Payload,
  req: PayloadRequest,
  record: ImportRecord,
) {
  const data: Record<string, unknown> = { ...record.data };
  const unresolved: SourceReference[] = [];
  const seasonTeams: number[] = [];
  const appearances: number[] = [];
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
        } else if (
          record.additiveAppearances &&
          reference.field === 'appearances'
        ) {
          if (appearances.includes(id)) {
            throw new Error('Duplicate mapped match appearance');
          }
          appearances.push(id);
        } else {
          data[reference.field] = id;
        }
      }
    }
  }
  if (record.reconcileTeams || seasonTeams.length) {
    data.teams = seasonTeams;
  }
  if (record.additiveAppearances) {
    const existing = await findExistingAppearanceIds({ payload, req, record });
    if (existing) {
      data.appearances = [...new Set([...existing, ...appearances])];
    } else {
      unresolved.push({
        field: 'match',
        sourceType: record.sourceType,
        sourceId: record.sourceId,
        targetCollection: 'matches',
      });
    }
  }
  if (record.replaceMatchEvents && Array.isArray(record.data.events)) {
    data.events = await resolveMatchEventReferences(
      payload,
      req,
      record.data.events as MatchEventInput[],
      unresolved,
    );
  }
  return { data, unresolved };
}

function recordComparisonData(
  record: ImportRecord,
  data: Record<string, unknown>,
): Record<string, unknown> {
  if (record.collection !== 'users') {
    return data;
  }
  return {
    email: data.email,
    displayName: data.displayName,
    roles: data.roles,
  };
}

function isDraftNarrative(
  collection: ImportRecord['collection'],
): collection is 'previews' | 'reports' | 'news' {
  return (
    collection === 'previews' ||
    collection === 'reports' ||
    collection === 'news'
  );
}

async function targetUnchanged(
  payload: Payload,
  req: PayloadRequest,
  record: ImportRecord,
  mapping: NonNullable<Awaited<ReturnType<typeof findMapping>>>,
  data: Record<string, unknown>,
) {
  const current: Record<string, unknown> | null = isDraftNarrative(
    record.collection,
  )
    ? (((
        await payload.find({
          collection: record.collection,
          draft: true,
          where: { id: { equals: mapping.targetId } },
          limit: 1,
          depth: 0,
          req,
          overrideAccess: true,
        })
      ).docs.at(0) as unknown as Record<string, unknown> | undefined) ?? null)
    : ((await payload.findByID({
        collection: record.collection,
        id: mapping.targetId,
        depth: 0,
        req,
        overrideAccess: true,
      })) as unknown as Record<string, unknown>);
  if (current === null) {
    return null;
  }
  if (record.collection === 'users') {
    const grant = await findRoleGrantForUser({
      payload,
      req,
      userId: mapping.targetId,
    }).catch(() => null);
    if (!grant || JSON.stringify(grant.roles) !== JSON.stringify(data.roles)) {
      return false;
    }
  }
  const expected = recordComparisonData(record, data);
  return (
    (mapping.sourceUpdatedAt ?? undefined) === record.sourceUpdatedAt &&
    Object.entries(expected).every(
      ([key, value]) =>
        JSON.stringify((current as unknown as Record<string, unknown>)[key]) ===
        JSON.stringify(value),
    )
  );
}

async function linkedMediaHasGeneratedFilenameAlt(
  payload: Payload,
  mediaId: number,
  req: PayloadRequest,
): Promise<boolean | null> {
  const media = (
    await payload.find({
      collection: 'media',
      where: { id: { equals: mediaId } },
      limit: 1,
      depth: 0,
      req,
      overrideAccess: true,
    })
  ).docs[0];
  if (!media || !readStringField(media, 'mimeType').startsWith('image/')) {
    return null;
  }
  const alt = readStringField(media, 'alt');
  if (alt.length === 0) {
    return false;
  }
  return alt === readStringField(media, 'filename');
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

/** Link an imported picture only when no editor has selected a photo. */
// eslint-disable-next-line complexity -- Validate both mappings before a transactionally guarded link.
export async function linkPlayerPhoto(
  payload: Payload,
  uid: number,
  fid: number,
  dryRun: boolean,
  simulatedMediaId?: number,
): Promise<'linked' | 'unchanged' | 'preserved' | 'unresolved'> {
  if (![uid, fid].every((id) => Number.isSafeInteger(id) && id > 0)) {
    throw new Error('Invalid player or picture source ID');
  }
  if (!dryRun && simulatedMediaId !== undefined) {
    throw new Error('Simulated media IDs are restricted to dry runs');
  }
  const req = await transactionRequest(payload);
  try {
    const playerMapping = await findMapping(
      payload,
      req,
      'drupal-user-player',
      String(uid),
    );
    const mediaMapping = await findMapping(payload, req, 'file', String(fid));
    if (
      !playerMapping ||
      playerMapping.targetCollection !== 'players' ||
      (!mediaMapping && simulatedMediaId === undefined) ||
      (mediaMapping && mediaMapping.targetCollection !== 'media')
    ) {
      await killTransaction(req);
      return 'unresolved';
    }
    const mediaId = Number(mediaMapping?.targetId ?? simulatedMediaId);
    if (!Number.isSafeInteger(mediaId) || mediaId <= 0) {
      throw new Error('Invalid mapped media ID');
    }
    const player = (
      await payload.find({
        collection: 'players',
        where: { id: { equals: playerMapping.targetId } },
        limit: 1,
        depth: 0,
        req,
        overrideAccess: true,
      })
    ).docs[0];
    const status = readStringField(player, 'status');
    if (!['active', 'reserve'].includes(status)) {
      await killTransaction(req);
      return 'unresolved';
    }
    const shouldClearImportedAlt: boolean | null = mediaMapping
      ? await linkedMediaHasGeneratedFilenameAlt(payload, mediaId, req)
      : false;
    if (shouldClearImportedAlt === null) {
      await killTransaction(req);
      return 'unresolved';
    }
    const current = readRelationId(player, 'photo');
    if (current !== null && current !== undefined) {
      if (Number(current) !== mediaId) {
        await killTransaction(req);
        return 'preserved';
      }
      if (shouldClearImportedAlt && !dryRun) {
        await payload.update({
          collection: 'media',
          id: mediaId,
          data: { alt: '' },
          req,
          overrideAccess: true,
        });
        await finishOwnedTransaction(req, undefined, false);
      } else {
        await killTransaction(req);
      }
      return 'unchanged';
    }
    if (!dryRun) {
      await payload.update({
        collection: 'players',
        id: player.id,
        data: { photo: mediaId },
        req,
        overrideAccess: true,
      });
      if (shouldClearImportedAlt) {
        await payload.update({
          collection: 'media',
          id: mediaId,
          data: { alt: '' },
          req,
          overrideAccess: true,
        });
      }
    }
    await finishOwnedTransaction(req, undefined, dryRun);
    return 'linked';
  } catch (error) {
    if (req.transactionID) {
      await killTransaction(req);
    }
    throw error;
  }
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

function readStringField(doc: unknown, key: string): string {
  if (typeof doc !== 'object' || doc === null || !(key in doc)) {
    return '';
  }
  const value = (doc as Record<string, unknown>)[key];
  return typeof value === 'string' ? value : '';
}

function readRelationId(doc: unknown, key: string): number | string | null {
  if (typeof doc !== 'object' || doc === null || !(key in doc)) {
    return null;
  }
  const value = (doc as Record<string, unknown>)[key];
  if (typeof value === 'number' || typeof value === 'string') {
    return value;
  }
  if (typeof value === 'object' && value !== null && 'id' in value) {
    const id = (value as Record<string, unknown>).id;
    return typeof id === 'number' || typeof id === 'string' ? id : null;
  }
  return null;
}

async function resolveUserCrosswalkTarget(
  payload: Payload,
  req: PayloadRequest,
  record: ImportRecord,
  mapping: Awaited<ReturnType<typeof findMapping>>,
): Promise<string | undefined> {
  if (record.collection !== 'users') {
    return undefined;
  }
  const email =
    typeof record.data.email === 'string'
      ? record.data.email.toLowerCase()
      : '';
  const byEmail = await payload.find({
    collection: 'users',
    where: { email: { equals: email } },
    limit: 2,
    depth: 0,
    req,
    overrideAccess: true,
  });
  if (mapping) {
    if (byEmail.docs.some((doc) => String(doc.id) !== mapping.targetId)) {
      throw new Error('User email belongs to another account');
    }
    return undefined;
  }
  if (!record.existingTargetId) {
    if (byEmail.docs.length > 0) {
      throw new Error('Existing user email requires explicit crosswalk');
    }
    return undefined;
  }
  const existing = await payload
    .findByID({
      collection: 'users',
      id: record.existingTargetId,
      depth: 0,
      req,
      overrideAccess: true,
    })
    .catch(() => null);
  if (!existing) {
    throw new Error('Crosswalk user target not found');
  }
  if (readStringField(existing, 'email').toLowerCase() !== email) {
    throw new Error('Crosswalk user email mismatch');
  }
  const existingMappings = await payload.find({
    collection: 'source-records',
    where: {
      and: [
        { targetCollection: { equals: 'users' } },
        { targetId: { equals: String(existing.id) } },
      ],
    },
    limit: 1,
    depth: 0,
    req,
    overrideAccess: true,
  });
  if (existingMappings.docs.length > 0) {
    throw new Error('Crosswalk user already mapped');
  }
  return String(existing.id);
}

async function reconcilePlayerUserLink(
  payload: Payload,
  req: PayloadRequest,
  record: ImportRecord,
  targetId: string,
): Promise<{ linkedPlayers: number; preservedPlayerLinks: number }> {
  if (record.collection === 'users' && record.sourceType === 'drupal-user') {
    const playerMapping = await findMapping(
      payload,
      req,
      'drupal-user-player',
      record.sourceId,
    );
    if (!playerMapping) {
      return { linkedPlayers: 0, preservedPlayerLinks: 0 };
    }
    const player = await payload.findByID({
      collection: 'players',
      id: playerMapping.targetId,
      depth: 0,
      req,
      overrideAccess: true,
    });
    const currentUser = readRelationId(player, 'user');
    if (currentUser === null || currentUser === undefined) {
      await payload.update({
        collection: 'players',
        id: player.id,
        data: { user: Number(targetId) },
        req,
        overrideAccess: true,
      });
      return { linkedPlayers: 1, preservedPlayerLinks: 0 };
    }
    return {
      linkedPlayers: 0,
      preservedPlayerLinks: String(currentUser) === targetId ? 0 : 1,
    };
  }
  if (
    record.collection === 'players' &&
    record.sourceType === 'drupal-user-player'
  ) {
    const userMapping = await findMapping(
      payload,
      req,
      'drupal-user',
      record.sourceId,
    );
    if (!userMapping) {
      return { linkedPlayers: 0, preservedPlayerLinks: 0 };
    }
    const player = await payload.findByID({
      collection: 'players',
      id: targetId,
      depth: 0,
      req,
      overrideAccess: true,
    });
    const currentUser = readRelationId(player, 'user');
    if (currentUser === null || currentUser === undefined) {
      await payload.update({
        collection: 'players',
        id: player.id,
        data: { user: Number(userMapping.targetId) },
        req,
        overrideAccess: true,
      });
      return { linkedPlayers: 1, preservedPlayerLinks: 0 };
    }
    return {
      linkedPlayers: 0,
      preservedPlayerLinks:
        String(currentUser) === userMapping.targetId ? 0 : 1,
    };
  }
  return { linkedPlayers: 0, preservedPlayerLinks: 0 };
}

async function upsertRecordAndMapping(
  payload: Payload,
  req: PayloadRequest,
  record: ImportRecord,
  mapping: Awaited<ReturnType<typeof findMapping>>,
  data: Record<string, unknown>,
  runId: string,
  crosswalkTargetId?: string,
) {
  const collection = record.collection;
  const writeData =
    collection === 'users'
      ? {
          email: data.email,
          displayName: data.displayName,
          roles: data.roles,
          ...(mapping || crosswalkTargetId
            ? {}
            : { password: randomBytes(32).toString('hex') }),
        }
      : data;
  const targetId = mapping?.targetId ?? crosswalkTargetId;
  const target = targetId
    ? await payload.update({
        collection,
        id: targetId,
        ...(isDraftNarrative(collection) ? { draft: true } : {}),
        data: writeData,
        req,
        overrideAccess: true,
        ...(collection === 'users'
          ? { context: { ...req.context, skipFirstUserBootstrap: true } }
          : {}),
      })
    : await payload.create({
        collection,
        ...(isDraftNarrative(collection) ? { draft: true } : {}),
        data: writeData as never,
        req,
        overrideAccess: true,
        ...(collection === 'users'
          ? { context: { ...req.context, skipFirstUserBootstrap: true } }
          : {}),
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
// eslint-disable-next-line complexity -- Preserve atomicity and reject conflicting draft writes.
export async function applyPayloadRecord(
  payload: Payload,
  record: ImportRecord,
  runId: string,
  dryRun: boolean,
  sharedReq?: PayloadRequest,
  beforeCommit?: (
    req: PayloadRequest,
    action: 'create' | 'update' | 'unchanged',
    details: {
      retainedTeams: number;
      linkedPlayers: number;
      preservedPlayerLinks: number;
      unresolved: SourceReference[];
    },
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
    if (record.requireExistingMapping && !mapping) {
      if (!sharedReq) {
        await killTransaction(req);
      }
      return {
        action: 'skipped',
        unresolved: [],
        reviewReason: 'missing_existing_match_mapping',
        retainedTeams: 0,
        linkedPlayers: 0,
        preservedPlayerLinks: 0,
      } as const;
    }
    const crosswalkTargetId = await resolveUserCrosswalkTarget(
      payload,
      req,
      record,
      mapping,
    );
    const resolved = await resolveReferences(payload, req, record);
    const { unresolved } = resolved;
    const blockingUnresolved = unresolved.filter(
      (reference) =>
        !(
          (record.additiveAppearances &&
            reference.field === 'appearances' &&
            reference.targetCollection === 'players') ||
          (record.replaceMatchEvents &&
            (reference.field === 'player' ||
              reference.field === 'assistPlayer') &&
            reference.targetCollection === 'players')
        ),
    );
    const { data, retainedTeams } = await reconcileSeasonTeams(
      payload,
      req,
      record,
      mapping,
      resolved,
    );
    const targetState =
      mapping &&
      blockingUnresolved.length === 0 &&
      !record.additiveAppearances &&
      !record.replaceMatchEvents
        ? await targetUnchanged(payload, req, record, mapping, data)
        : false;
    if (mapping && targetState === true) {
      const unchangedLinkResult = await reconcilePlayerUserLink(
        payload,
        req,
        record,
        mapping.targetId,
      );
      if (unchangedLinkResult.linkedPlayers > 0) {
        await finishOwnedTransaction(req, sharedReq, dryRun);
      } else if (!sharedReq) {
        await killTransaction(req);
      }
      return {
        action: 'unchanged',
        unresolved,
        retainedTeams,
        ...unchangedLinkResult,
      } as const;
    }
    if (blockingUnresolved.length) {
      if (!sharedReq) {
        await killTransaction(req);
      }
      return {
        action: 'skipped',
        unresolved,
        retainedTeams,
        linkedPlayers: 0,
        preservedPlayerLinks: 0,
      } as const;
    }
    if (record.additiveAppearances && mapping) {
      const current = await payload
        .findByID({
          collection: 'matches',
          id: mapping.targetId,
          depth: 0,
          req,
          overrideAccess: true,
        })
        .catch(() => null);
      if (!current) {
        if (!sharedReq) {
          await killTransaction(req);
        }
        return {
          action: 'skipped',
          unresolved: [
            {
              field: 'match',
              sourceType: record.sourceType,
              sourceId: record.sourceId,
              targetCollection: 'matches',
            },
          ],
          reviewReason: 'mapped_match_missing',
          retainedTeams: 0,
          linkedPlayers: 0,
          preservedPlayerLinks: 0,
        } as const;
      }
      const relationshipIds = (value: unknown): number[] =>
        (Array.isArray(value) ? value : [])
          .map((item) => {
            if (typeof item === 'number') {
              return item;
            }
            if (typeof item === 'object' && item !== null && 'id' in item) {
              return Number((item as { id: unknown }).id);
            }
            return Number.NaN;
          })
          .filter((id) => Number.isSafeInteger(id) && id > 0);
      const existingIds = relationshipIds(current.appearances);
      const desiredIds = relationshipIds(data.appearances);
      const unchanged =
        existingIds.length === desiredIds.length &&
        existingIds.every((id) => desiredIds.includes(id));
      if (unchanged) {
        if (beforeCommit && !dryRun) {
          await beforeCommit(req, 'unchanged', {
            retainedTeams: 0,
            linkedPlayers: 0,
            preservedPlayerLinks: 0,
            unresolved,
          });
          await finishOwnedTransaction(req, sharedReq, dryRun);
        } else if (!sharedReq) {
          await killTransaction(req);
        }
        return {
          action: 'unchanged',
          unresolved,
          retainedTeams: 0,
          linkedPlayers: 0,
          preservedPlayerLinks: 0,
        } as const;
      }
      await payload.update({
        collection: 'matches',
        id: mapping.targetId,
        data: { appearances: desiredIds },
        req,
        overrideAccess: true,
      });
      if (beforeCommit && !dryRun) {
        await beforeCommit(req, 'update', {
          retainedTeams: 0,
          linkedPlayers: 0,
          preservedPlayerLinks: 0,
          unresolved,
        });
      }
      await finishOwnedTransaction(req, sharedReq, dryRun);
      return {
        action: 'update',
        unresolved,
        retainedTeams: 0,
        linkedPlayers: 0,
        preservedPlayerLinks: 0,
      } as const;
    }
    if (record.replaceMatchEvents && mapping) {
      const current = await payload
        .findByID({
          collection: 'matches',
          id: mapping.targetId,
          depth: 0,
          req,
          overrideAccess: true,
        })
        .catch(() => null);
      if (!current) {
        if (!sharedReq) {
          await killTransaction(req);
        }
        return {
          action: 'skipped',
          unresolved: [
            {
              field: 'match',
              sourceType: record.sourceType,
              sourceId: record.sourceId,
              targetCollection: 'matches',
            },
          ],
          reviewReason: 'mapped_match_missing',
          retainedTeams: 0,
          linkedPlayers: 0,
          preservedPlayerLinks: 0,
        } as const;
      }
      const normalizeEvent = (item: unknown) => {
        if (typeof item !== 'object' || item === null) {
          return null;
        }
        const obj = item as Record<string, unknown>;
        const player = readRelationId(obj, 'player');
        const assistPlayer = readRelationId(obj, 'assistPlayer');
        const minute = typeof obj.minute === 'number' ? obj.minute : null;
        return {
          eventType: typeof obj.eventType === 'string' ? obj.eventType : 'goal',
          ownGoal: typeof obj.ownGoal === 'string' ? obj.ownGoal : 'none',
          minute,
          player: player === null ? null : Number(player),
          assistPlayer: assistPlayer === null ? null : Number(assistPlayer),
        };
      };
      const existingEvents = (
        Array.isArray(current.events) ? current.events : []
      )
        .map(normalizeEvent)
        .filter((item) => item !== null);
      const desiredEvents = Array.isArray(data.events)
        ? (data.events as ResolvedMatchEvent[])
        : [];
      const desiredNormalized = desiredEvents.map(normalizeEvent);
      const unchanged =
        existingEvents.length === desiredNormalized.length &&
        JSON.stringify(existingEvents) === JSON.stringify(desiredNormalized);
      if (unchanged) {
        if (beforeCommit && !dryRun) {
          await beforeCommit(req, 'unchanged', {
            retainedTeams: 0,
            linkedPlayers: 0,
            preservedPlayerLinks: 0,
            unresolved,
          });
          await finishOwnedTransaction(req, sharedReq, dryRun);
        } else if (!sharedReq) {
          await killTransaction(req);
        }
        return {
          action: 'unchanged',
          unresolved,
          retainedTeams: 0,
          linkedPlayers: 0,
          preservedPlayerLinks: 0,
        } as const;
      }
      await payload.update({
        collection: 'matches',
        id: mapping.targetId,
        data: { events: desiredEvents },
        req,
        overrideAccess: true,
      });
      if (beforeCommit && !dryRun) {
        await beforeCommit(req, 'update', {
          retainedTeams: 0,
          linkedPlayers: 0,
          preservedPlayerLinks: 0,
          unresolved,
        });
      }
      await finishOwnedTransaction(req, sharedReq, dryRun);
      return {
        action: 'update',
        unresolved,
        retainedTeams: 0,
        linkedPlayers: 0,
        preservedPlayerLinks: 0,
      } as const;
    }
    if (mapping && isDraftNarrative(record.collection)) {
      if (!sharedReq) {
        await killTransaction(req);
      }
      const prefixMap = {
        previews: 'preview',
        reports: 'report',
        news: 'news',
      } as const;
      const prefix = prefixMap[record.collection];
      return {
        action: 'skipped',
        unresolved,
        reviewReason: `${prefix}_${targetState === null ? 'missing' : 'changed'}`,
        retainedTeams,
        linkedPlayers: 0,
        preservedPlayerLinks: 0,
      } as const;
    }
    const target = await upsertRecordAndMapping(
      payload,
      req,
      record,
      mapping,
      data,
      runId,
      crosswalkTargetId,
    );
    const linkResult = await reconcilePlayerUserLink(
      payload,
      req,
      record,
      String(target.id),
    );
    const action = mapping || crosswalkTargetId ? 'update' : 'create';
    if (beforeCommit && !dryRun) {
      await beforeCommit(req, action, {
        retainedTeams,
        ...linkResult,
        unresolved,
      });
    }
    await finishOwnedTransaction(req, sharedReq, dryRun);
    if (!sharedReq && !dryRun) {
      await verifyCommittedMapping(payload, record, String(target.id), runId);
    }
    return {
      action,
      unresolved,
      retainedTeams,
      ...linkResult,
    } as const;
  } catch (error) {
    if (!sharedReq) {
      await killTransaction(req);
    }
    throw error;
  }
}
