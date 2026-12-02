import type {
  Access,
  CollectionConfig,
  FieldAccess,
  GlobalConfig,
} from 'payload';
import { resolveRequestRoles } from './requestRoles';
import { extractRelationId } from './relations';
import {
  isUserRole,
  isValidUserRoleValue,
  userRoleOptions,
  userRoles,
  type UserRole,
} from './userRoles';

export { extractRelationId };
export { isUserRole, userRoleOptions, userRoles };
export type { UserRole };

type RoleBearingUser =
  | {
      id?: number | string;
      roles?: unknown;
    }
  | null
  | undefined;

export function getUserRoles(user: RoleBearingUser): UserRole[] {
  if (!Array.isArray(user?.roles)) {
    return [];
  }

  return user.roles.filter(
    (role): role is UserRole =>
      typeof role === 'string' && isValidUserRoleValue(role),
  );
}

export function hasRole(user: RoleBearingUser, role: UserRole): boolean {
  return getUserRoles(user).includes(role);
}

export function hasAnyRole(
  user: RoleBearingUser,
  roles: readonly UserRole[],
): boolean {
  return getUserRoles(user).some((role) => roles.includes(role));
}

export function isAuthenticated(user: unknown): boolean {
  return Boolean(user);
}

type AccessArgs = Parameters<Access>[0];

export const denyAll: Access = () => false;

export const denyAllAdmin = (): boolean => false;

export const denyAllField: FieldAccess = () => false;

function hasAnyOfAssignedRoles(
  assignedRoles: readonly UserRole[],
  allowedRoles: readonly UserRole[],
): boolean {
  return assignedRoles.some((role) => allowedRoles.includes(role));
}

async function assignedRolesForRequest(
  req: AccessArgs['req'],
): Promise<UserRole[]> {
  return (await resolveRequestRoles(req)) ?? [];
}

export async function requestHasRole(
  req: AccessArgs['req'],
  role: UserRole,
): Promise<boolean> {
  return (await assignedRolesForRequest(req)).includes(role);
}

export const allowRoles =
  (roles: readonly UserRole[]): Access =>
  async ({ req }) =>
    hasAnyOfAssignedRoles(await assignedRolesForRequest(req), roles);

export const allowRolesField =
  (roles: readonly UserRole[]): FieldAccess =>
  async ({ req }) =>
    hasAnyOfAssignedRoles(await assignedRolesForRequest(req), roles);

/**
 * Admin navigation and client-side affordances still use the roles attached to
 * the request user. HTTP requests get current grant roles from the auth
 * strategy; the server access checks below never trust this value.
 */
export const hideFromAdminUnlessRoles =
  (roles: readonly UserRole[]) =>
  ({ user }: { user: RoleBearingUser }): boolean =>
    !hasAnyRole(user, roles);

export const hasAnyAssignedRole = allowRoles(userRoles);
export const canAccessAdmin = async ({ req }: AccessArgs): Promise<boolean> =>
  hasAnyOfAssignedRoles(await assignedRolesForRequest(req), userRoles);
export const isAdministrator = allowRoles(['administrator']);
export const isDirector = allowRoles(['administrator', 'director']);
export const isTeamManager = allowRoles(['administrator', 'team-manager']);
export const isTreasurer = allowRoles(['administrator', 'treasurer']);
export const isEditorial = allowRoles(['administrator', 'editor']);
export const isMember = allowRoles(['administrator', 'member']);

const activePlayerCache = new WeakMap<object, Promise<boolean>>();

type CountCapablePayload = {
  count?: (args: {
    collection: 'players';
    overrideAccess: true;
    req: AccessArgs['req'];
    where: {
      and: [
        { user: { equals: number | string } },
        { status: { equals: 'active' } },
      ];
    };
  }) => Promise<{ totalDocs: number }>;
};

export async function isActiveLinkedPlayer(
  req: AccessArgs['req'],
): Promise<boolean> {
  const assignedRoles = await assignedRolesForRequest(req);
  const user = req.user as RoleBearingUser;
  if (
    !user ||
    !hasAnyOfAssignedRoles(assignedRoles, userRoles) ||
    user.id === undefined
  ) {
    return false;
  }

  const cached = activePlayerCache.get(req);
  if (cached) {
    return cached;
  }

  const payloadWithCount = req.payload as CountCapablePayload | undefined;
  if (typeof payloadWithCount?.count !== 'function') {
    return false;
  }

  const lookupPromise = payloadWithCount
    .count({
      collection: 'players',
      overrideAccess: true,
      req,
      where: {
        and: [{ user: { equals: user.id } }, { status: { equals: 'active' } }],
      },
    })
    .then((result) => result.totalDocs > 0);

  activePlayerCache.set(req, lookupPromise);

  return lookupPromise;
}

export const allowRolesOrActivePlayer =
  (roles: readonly UserRole[]): Access =>
  async ({ req }) => {
    const assignedRoles = await assignedRolesForRequest(req);
    const user = req.user as RoleBearingUser;
    if (!user || !hasAnyOfAssignedRoles(assignedRoles, userRoles)) {
      return false;
    }

    if (hasAnyOfAssignedRoles(assignedRoles, roles)) {
      return true;
    }

    if (user.id === undefined) {
      return false;
    }

    return isActiveLinkedPlayer(req);
  };

export const allowEditorialOwnerOrAdmin =
  (ownerField: string): Access =>
  async ({ req }) => {
    const assignedRoles = await assignedRolesForRequest(req);
    if (!hasAnyOfAssignedRoles(assignedRoles, ['administrator', 'editor'])) {
      return false;
    }

    if (assignedRoles.includes('administrator')) {
      return true;
    }

    if (req.user?.id === undefined) {
      return false;
    }

    return { [ownerField]: { equals: req.user.id } };
  };

export const isAdministratorField: FieldAccess = allowRolesField([
  'administrator',
]);

export const isDirectorField: FieldAccess = allowRolesField([
  'administrator',
  'director',
]);

export const isSelfOrDirectorField: FieldAccess = async ({ req, doc, id }) => {
  const assignedRoles = await assignedRolesForRequest(req);
  if (!hasAnyOfAssignedRoles(assignedRoles, userRoles)) {
    return false;
  }

  if (hasAnyOfAssignedRoles(assignedRoles, ['administrator', 'director'])) {
    return true;
  }

  if (req.user?.id === undefined) {
    return false;
  }

  const targetId = (doc as { id?: unknown } | undefined)?.id ?? id;
  return targetId === req.user.id;
};

function containsAdministratorRole(roles: unknown): boolean {
  if (roles === 'administrator') {
    return true;
  }

  return Array.isArray(roles) && roles.includes('administrator');
}

export const allowUsersRead: Access = async ({ req }) => {
  const assignedRoles = await assignedRolesForRequest(req);
  if (!hasAnyOfAssignedRoles(assignedRoles, userRoles)) {
    return false;
  }

  if (hasAnyOfAssignedRoles(assignedRoles, ['administrator', 'director'])) {
    return true;
  }

  if (req.user?.id === undefined) {
    return false;
  }

  return { id: { equals: req.user.id } };
};

export const allowUsersCreate: Access = async ({ req, data }) => {
  const assignedRoles = await assignedRolesForRequest(req);
  if (!hasAnyOfAssignedRoles(assignedRoles, userRoles)) {
    return false;
  }

  if (assignedRoles.includes('administrator')) {
    return true;
  }

  if (!assignedRoles.includes('director')) {
    return false;
  }

  const submittedRoles = (data as { roles?: unknown } | undefined)?.roles;
  return !containsAdministratorRole(submittedRoles);
};

export const allowUsersUpdate: Access = async ({ req }) => {
  const assignedRoles = await assignedRolesForRequest(req);
  if (!hasAnyOfAssignedRoles(assignedRoles, userRoles)) {
    return false;
  }

  if (assignedRoles.includes('administrator')) {
    return true;
  }

  if (req.user?.id === undefined) {
    return false;
  }

  return { id: { equals: req.user.id } };
};

export const canCreateUserRolesField: FieldAccess = async ({
  req,
  data,
  siblingData,
}) => {
  const assignedRoles = await assignedRolesForRequest(req);
  if (!hasAnyOfAssignedRoles(assignedRoles, userRoles)) {
    return false;
  }

  if (assignedRoles.includes('administrator')) {
    return true;
  }

  if (!assignedRoles.includes('director')) {
    return false;
  }

  const submittedRoles =
    (siblingData as { roles?: unknown } | undefined)?.roles ??
    (data as { roles?: unknown } | undefined)?.roles;

  return !containsAdministratorRole(submittedRoles);
};

export function createCollectionAccess(
  overrides: CollectionConfig['access'] = {},
): NonNullable<CollectionConfig['access']> {
  return {
    create: denyAll,
    read: denyAll,
    update: denyAll,
    delete: denyAll,
    readVersions: denyAll,
    unlock: denyAll,
    ...overrides,
  };
}

export function createAuthCollectionAccess(
  overrides: CollectionConfig['access'] = {},
): NonNullable<CollectionConfig['access']> {
  return {
    admin: denyAllAdmin,
    ...createCollectionAccess(overrides),
  };
}

export function createGlobalAccess(
  overrides: GlobalConfig['access'] = {},
): NonNullable<GlobalConfig['access']> {
  return {
    read: denyAll,
    update: denyAll,
    readVersions: denyAll,
    ...overrides,
  };
}

export function withDefaultDenyCollectionAccess(
  collection: CollectionConfig,
): CollectionConfig {
  return {
    ...collection,
    lockDocuments: false,
    access: collection.auth
      ? createAuthCollectionAccess(collection.access)
      : createCollectionAccess(collection.access),
  };
}

export function withDefaultDenyGlobalAccess(
  globalConfig: GlobalConfig,
): GlobalConfig {
  return {
    ...globalConfig,
    lockDocuments: false,
    access: createGlobalAccess(globalConfig.access),
  };
}
