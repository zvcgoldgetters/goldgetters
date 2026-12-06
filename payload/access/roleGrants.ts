import type { Payload, PayloadRequest } from 'payload';
import { extractRelationId } from './relations';
import { isUserRole, type UserRole } from './userRoles';

export type RoleGrantReaderArgs = {
  payload: Pick<Payload, 'find'>;
  req?: PayloadRequest;
  userId: number | string | null | undefined;
};

/**
 * Reads the grant that belongs to exactly this user. A grant whose user link
 * was cleared by a failed cleanup, or that points at another user, never
 * matches. Missing and unreadable grants fail closed.
 */
export async function findRoleGrantForUser({
  payload,
  req,
  userId,
}: RoleGrantReaderArgs): Promise<{
  id: number | string;
  roles: UserRole[];
} | null> {
  if (userId === null || userId === undefined) {
    return null;
  }

  const grants = await payload.find({
    collection: 'role-grants',
    depth: 0,
    limit: 2,
    overrideAccess: true,
    req,
    where: { user: { equals: userId } },
  });
  if (
    grants.docs.length !== 1 ||
    (typeof grants.totalDocs === 'number' && grants.totalDocs !== 1)
  ) {
    return null;
  }

  const grant = grants.docs[0];
  const linkedUserId = extractRelationId(grant.user);

  if (linkedUserId === undefined) {
    return null;
  }

  if (String(linkedUserId) !== String(userId)) {
    return null;
  }

  const roles: unknown = grant.roles;
  if (
    !Array.isArray(roles) ||
    roles.length === 0 ||
    !roles.every((role): role is UserRole => isUserRole(role))
  ) {
    return null;
  }

  return { id: grant.id, roles };
}

/**
 * Returns the roles that authorize this user, or null when no readable grant
 * exists. Callers must deny access on null; an orphaned grant authorizes no
 * one.
 */
export async function getUserGrantRoles({
  payload,
  req,
  userId,
}: RoleGrantReaderArgs): Promise<UserRole[] | null> {
  const grant = await findRoleGrantForUser({ payload, req, userId });
  if (grant === null) {
    return null;
  }

  const roles = grant.roles;
  if (!Array.isArray(roles) || roles.length === 0) {
    return null;
  }

  return roles;
}
