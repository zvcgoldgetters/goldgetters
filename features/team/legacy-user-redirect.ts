import { getPayload, type Payload } from 'payload';

const POSITIVE_INT_PATTERN = /^[1-9]\d*$/;
const PUBLIC_PLAYER_STATUSES = new Set([
  'active',
  'reserve',
  'historical',
  'inactive',
]);

export function parseLegacyDrupalUid(uid: string): string | null {
  const trimmed = uid.trim();
  if (
    !POSITIVE_INT_PATTERN.test(trimmed) ||
    !Number.isSafeInteger(Number(trimmed))
  ) {
    return null;
  }
  return trimmed;
}

export async function resolveLegacyDrupalUserRedirectPath(
  rawUid: string,
  payloadClient?: Payload,
): Promise<string | null> {
  const uid = parseLegacyDrupalUid(rawUid);
  if (!uid) {
    return null;
  }

  const payload =
    payloadClient ??
    (await (async () => {
      const { default: configPromise } = await import('@payload-config');
      return getPayload({ config: configPromise });
    })());

  const sourceRecords = await payload.find({
    collection: 'source-records',
    overrideAccess: true,
    depth: 0,
    limit: 1,
    pagination: false,
    select: {
      targetId: true,
    },
    where: {
      and: [
        { sourceType: { equals: 'drupal-user-player' } },
        { sourceId: { equals: uid } },
        { targetCollection: { equals: 'players' } },
      ],
    },
  });

  const targetId = sourceRecords.docs[0]?.targetId;
  if (
    typeof targetId !== 'string' ||
    !POSITIVE_INT_PATTERN.test(targetId) ||
    !Number.isSafeInteger(Number(targetId))
  ) {
    return null;
  }

  const player = await payload.findByID({
    collection: 'players',
    id: Number(targetId),
    overrideAccess: true,
    depth: 0,
    disableErrors: true,
    select: {
      id: true,
      status: true,
    },
  });

  if (!player || !PUBLIC_PLAYER_STATUSES.has(player.status)) {
    return null;
  }

  return `/team/${player.id}`;
}
