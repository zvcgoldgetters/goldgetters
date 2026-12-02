import type { PayloadRequest } from 'payload';
import { getUserGrantRoles } from './roleGrants';
import type { UserRole } from './userRoles';

const requestRoles = new WeakMap<object, Promise<UserRole[] | null>>();

/**
 * Resolves the current roles for the request user from the grant store, once
 * per request. This is the only server-side authorization source; role values
 * carried by a JWT or a user snapshot are never trusted.
 */
export function resolveRequestRoles(
  req: PayloadRequest | undefined,
): Promise<UserRole[] | null> {
  if (!req?.user || req.user.id === undefined) {
    return Promise.resolve(null);
  }

  const cached = requestRoles.get(req);
  if (cached) {
    return cached;
  }

  const resolved = getUserGrantRoles({
    payload: req.payload,
    req,
    userId: req.user.id,
  }).catch(() => null);
  requestRoles.set(req, resolved);
  return resolved;
}

/**
 * Seeds the per-request cache from an auth strategy so access checks do not
 * repeat the grant lookup.
 */
export function primeRequestRoles(
  req: PayloadRequest,
  roles: UserRole[],
): void {
  requestRoles.set(req, Promise.resolve(roles));
}

export function clearRequestRoles(req: PayloadRequest): void {
  requestRoles.delete(req);
}
