import { JWTAuthentication, type AuthStrategy } from 'payload';
import { getUserGrantRoles } from '../access/roleGrants';
import { primeRequestRoles } from '../access/requestRoles';
import type { UserRole } from '../access/userRoles';

/**
 * Resolves the authenticated server-side roles from the role-grant collection
 * instead of trusting role values carried in the token or user snapshot.
 *
 * Missing, conflicting or unreadable grants produce no roles, so every access
 * check fails closed. The token's `roles` field remains only as a client-side
 * display snapshot.
 */
export const grantRolesStrategy: AuthStrategy = {
  name: 'grant-roles',
  authenticate: async (args) => {
    const result = await JWTAuthentication(args);
    const user = result.user;
    if (!user || user.id === undefined) {
      return result;
    }

    const resolvedRoles = await getUserGrantRoles({
      payload: args.payload,
      req: args.req,
      userId: user.id,
    }).catch((): UserRole[] | null => null);
    const roles: UserRole[] = resolvedRoles ?? [];

    if (args.req) {
      primeRequestRoles(args.req, roles);
    }

    return {
      ...result,
      user: { ...user, roles },
    };
  },
};
