import type { Payload, PayloadRequest } from 'payload';
import { extractRelationId, isUserRole, type UserRole } from '../access/roles';

type GrantStatus = 'conflict' | 'matched' | 'missing';

function validRoles(roles: unknown): roles is UserRole[] {
  return (
    Array.isArray(roles) &&
    roles.length > 0 &&
    roles.every(isUserRole) &&
    new Set(roles).size === roles.length
  );
}

function classifyGrant(
  roles: unknown,
  existing: { id: number | string; roles?: unknown } | undefined,
): GrantStatus {
  if (!validRoles(roles)) {
    return 'conflict';
  }
  if (!existing) {
    return 'missing';
  }
  return JSON.stringify(existing.roles) === JSON.stringify(roles)
    ? 'matched'
    : 'conflict';
}

export type RoleGrantReconciliation = {
  conflictUserIds: string[];
  createdGrantIds: string[];
  matchedUserIds: string[];
  missingUserIds: string[];
  orphanGrantIds: string[];
  removedOrphanGrantIds: string[];
};

/**
 * Inspects and optionally repairs the grant store. Report-only by default:
 * missing grants and orphan grants are reported without mutating data.
 *
 * `removeOrphans` deletes only unlinked orphan grants.
 * `createMissingFromUsers` backfills missing grants from `users.roles` and
 * must only be used before cutover (while `users.roles` is authoritative);
 * after cutover, recovery must restore a verified grant backup instead.
 */
export async function reconcileRoleGrants({
  createMissingFromUsers = false,
  payload,
  req,
  removeOrphans = false,
}: {
  createMissingFromUsers?: boolean;
  payload: Payload;
  req: PayloadRequest;
  removeOrphans?: boolean;
}): Promise<RoleGrantReconciliation> {
  const users = await payload.find({
    collection: 'users',
    context: { ...req.context, skipRoleGrantProjection: true },
    depth: 0,
    overrideAccess: true,
    pagination: false,
    req,
  });
  const grants = await payload.find({
    collection: 'role-grants',
    depth: 0,
    overrideAccess: true,
    pagination: false,
    req,
  });
  const userIds = new Set(users.docs.map((user) => String(user.id)));
  const grantEntries = grants.docs.flatMap((grant) => {
    const userId = extractRelationId(grant.user);
    return userId !== undefined && userIds.has(String(userId))
      ? [[String(userId), grant] as const]
      : [];
  });
  const grantsByUser = new Map(grantEntries);
  const orphanGrants = grants.docs.filter((grant) => {
    const userId = extractRelationId(grant.user);
    return userId === undefined || !userIds.has(String(userId));
  });

  const analysed = users.docs.map((user) => {
    const roles: unknown = user.roles;
    return {
      roles,
      status: classifyGrant(roles, grantsByUser.get(String(user.id))),
      user,
    };
  });
  const conflictUserIds = analysed
    .filter(({ status }) => status === 'conflict')
    .map(({ user }) => String(user.id));

  const missingUsers = analysed.filter(({ status }) => status === 'missing');
  const missingUserIds = missingUsers.map(({ user }) => String(user.id));

  if (conflictUserIds.length > 0 && (createMissingFromUsers || removeOrphans)) {
    throw new Error(
      `Role grants differ for users ${conflictUserIds.join(', ')}; reconcile the source data before retrying.`,
    );
  }

  const createdGrantIds = createMissingFromUsers
    ? await missingUsers.reduce(
        async (createdIdsPromise, { roles, user }) => {
          const createdIds = await createdIdsPromise;
          if (!validRoles(roles)) {
            throw new Error('Cannot create a grant with invalid roles');
          }
          const created = await payload.create({
            collection: 'role-grants',
            data: { user: user.id, roles },
            overrideAccess: true,
            req,
          });
          return [...createdIds, String(created.id)];
        },
        Promise.resolve([] as string[]),
      )
    : [];

  const removedOrphanGrantIds = removeOrphans
    ? await orphanGrants.reduce(
        async (removedIdsPromise, grant) => {
          const removedIds = await removedIdsPromise;
          await payload.delete({
            collection: 'role-grants',
            id: grant.id,
            overrideAccess: true,
            req,
          });
          return [...removedIds, String(grant.id)];
        },
        Promise.resolve([] as string[]),
      )
    : [];

  return {
    conflictUserIds,
    createdGrantIds,
    matchedUserIds: analysed
      .filter(({ status }) => status === 'matched')
      .map(({ user }) => String(user.id)),
    missingUserIds,
    orphanGrantIds: orphanGrants.map((grant) => String(grant.id)),
    removedOrphanGrantIds,
  };
}
