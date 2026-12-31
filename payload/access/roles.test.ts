import type { CollectionConfig, GlobalConfig, PayloadRequest } from 'payload';
import { describe, expect, it, vi } from 'vitest';
import {
  allowEditorialOwnerOrAdmin,
  allowRolesOrActivePlayer,
  allowUsersCreate,
  allowUsersRead as allowUsersReadAccess,
  allowUsersUpdate as allowUsersUpdateAccess,
  canCreateUserRolesField,
  createAuthCollectionAccess,
  createCollectionAccess,
  createGlobalAccess,
  denyAll,
  denyAllAdmin,
  denyAllField,
  getUserRoles,
  hasAnyAssignedRole as hasAnyAssignedRoleAccess,
  hasAnyRole,
  hasRole,
  hideFromAdminUnlessRoles,
  isActiveLinkedPlayer,
  isAdministrator as isAdministratorAccess,
  isAdministratorField,
  isAuthenticated,
  isDirector as isDirectorAccess,
  isDirectorField,
  isEditorial as isEditorialAccess,
  isMember as isMemberAccess,
  isSelfOrDirectorField,
  isTeamManager as isTeamManagerAccess,
  isTreasurer as isTreasurerAccess,
  userRoleOptions,
  userRoles,
  withDefaultDenyCollectionAccess,
  withDefaultDenyGlobalAccess,
} from './roles';

const argsFor = (req: PayloadRequest) => ({ req });
const hasAnyAssignedRole = (req: PayloadRequest) =>
  hasAnyAssignedRoleAccess(argsFor(req));
const isAdministrator = (req: PayloadRequest) =>
  isAdministratorAccess(argsFor(req));
const isMember = (req: PayloadRequest) => isMemberAccess(argsFor(req));
const isTreasurer = (req: PayloadRequest) => isTreasurerAccess(argsFor(req));
const isDirector = (req: PayloadRequest) => isDirectorAccess(argsFor(req));
const isTeamManager = (req: PayloadRequest) =>
  isTeamManagerAccess(argsFor(req));
const isEditorial = (req: PayloadRequest) => isEditorialAccess(argsFor(req));
const allowUsersRead = (req: PayloadRequest) =>
  allowUsersReadAccess(argsFor(req));
const allowUsersUpdate = (req: PayloadRequest) =>
  allowUsersUpdateAccess(argsFor(req));

function resolveGrantRoles(
  user: unknown,
  options: { grantRoles?: readonly string[] | null } = {},
): unknown {
  if (options.grantRoles !== undefined) {
    return options.grantRoles;
  }
  const userRecord = typeof user === 'object' && user !== null ? user : null;
  if (userRecord && 'roles' in userRecord) {
    return userRecord.roles;
  }
  return null;
}

function reqForUser(
  user: unknown,
  options: {
    context?: Record<string, unknown>;
    countTotalDocs?: number;
    grantRoles?: readonly string[] | null;
  } = {},
) {
  const count =
    options.countTotalDocs === undefined
      ? undefined
      : vi.fn().mockResolvedValue({ totalDocs: options.countTotalDocs });
  const userRecord = typeof user === 'object' && user !== null ? user : null;
  const userId = userRecord && 'id' in userRecord ? userRecord.id : undefined;
  const grantRoles = resolveGrantRoles(user, options);
  const find = vi.fn().mockResolvedValue({
    docs:
      userId === undefined || grantRoles === null
        ? []
        : [{ id: 7, roles: grantRoles, user: userId }],
  });

  return {
    count,
    find,
    req: {
      context: options.context ?? {},
      payload: { count, find },
      user,
    } as unknown as PayloadRequest,
  };
}

describe('Payload user roles and deny-by-default access', () => {
  it('defines the club front-office role vocabulary and labels', () => {
    expect(userRoles).toEqual([
      'administrator',
      'director',
      'team-manager',
      'treasurer',
      'editor',
      'member',
    ]);
    expect(userRoleOptions).toEqual([
      { label: 'Beheerder', value: 'administrator' },
      { label: 'Bestuurder', value: 'director' },
      { label: 'Ploegverantwoordelijke', value: 'team-manager' },
      { label: 'Penningmeester', value: 'treasurer' },
      { label: 'Redacteur', value: 'editor' },
      { label: 'Lid', value: 'member' },
    ]);
  });

  it('extracts and matches multiple roles without trusting malformed values', () => {
    expect(getUserRoles({ roles: ['treasurer', 'member'] })).toEqual([
      'treasurer',
      'member',
    ]);
    expect(getUserRoles({ roles: ['editor', 'unknown'] })).toEqual(['editor']);
    expect(getUserRoles({ roles: 'administrator' })).toEqual([]);
    expect(getUserRoles({ roles: [] })).toEqual([]);
    expect(getUserRoles(null)).toEqual([]);

    expect(hasRole({ roles: ['treasurer', 'member'] }, 'treasurer')).toBe(true);
    expect(hasRole({ roles: ['treasurer', 'member'] }, 'member')).toBe(true);
    expect(hasRole({ roles: ['member'] }, 'treasurer')).toBe(false);
    expect(hasRole({ roles: ['administrator'] }, 'administrator')).toBe(true);
    expect(hasRole(null, 'administrator')).toBe(false);
  });

  it('matches any role in an allowed role set across single and multi-role users', () => {
    expect(
      hasAnyRole({ roles: ['team-manager'] }, [
        'administrator',
        'team-manager',
      ]),
    ).toBe(true);
    expect(
      hasAnyRole({ roles: ['member', 'team-manager'] }, [
        'administrator',
        'team-manager',
      ]),
    ).toBe(true);
    expect(
      hasAnyRole({ roles: ['member'] }, ['administrator', 'team-manager']),
    ).toBe(false);
    expect(hasAnyRole({ roles: ['unknown'] }, userRoles)).toBe(false);
  });

  it('distinguishes authenticated users from anonymous requests', () => {
    expect(isAuthenticated({ id: 'user-1' })).toBe(true);
    expect(isAuthenticated(null)).toBe(false);
    expect(isAuthenticated(undefined)).toBe(false);
  });

  it('reads role predicates from grants and ignores stale user roles', async () => {
    const { req } = reqForUser(
      { id: 1, roles: ['administrator'] },
      {
        grantRoles: ['member'],
      },
    );
    expect(await isAdministrator(req)).toBe(false);
    expect(await hasAnyAssignedRole(req)).toBe(true);
    expect(
      await isMember(
        reqForUser({ id: 1, roles: [] }, { grantRoles: ['member'] }).req,
      ),
    ).toBe(true);

    const multi = reqForUser(
      { id: 2, roles: [] },
      { grantRoles: ['treasurer', 'member'] },
    );
    expect(await isTreasurer(multi.req)).toBe(true);
    expect(await isDirector(multi.req)).toBe(false);
    expect(await isTeamManager(multi.req)).toBe(false);
    expect(await isEditorial(multi.req)).toBe(false);

    const director = reqForUser(
      { id: 3, roles: [] },
      { grantRoles: ['director'] },
    );
    expect(await isDirector(director.req)).toBe(true);

    expect(await isMember(reqForUser(null).req)).toBe(false);
    expect(
      await isMember(
        reqForUser({ id: 4, roles: ['member'] }, { grantRoles: null }).req,
      ),
    ).toBe(false);
  });

  it('denies all access by default including administrators when omitted', async () => {
    const admin = reqForUser({ id: 1, roles: ['administrator'] }).req;
    const anon = reqForUser(null).req;

    expect(denyAll(argsFor(admin))).toBe(false);
    expect(denyAll(argsFor(anon))).toBe(false);
    expect(denyAllAdmin()).toBe(false);
    expect(denyAllField(argsFor(admin))).toBe(false);

    const collectionAccess = createCollectionAccess({
      read: isAdministratorAccess,
    });
    expect(await collectionAccess.read?.(argsFor(admin))).toBe(true);
    expect(await collectionAccess.create?.(argsFor(admin))).toBe(false);
    expect(await collectionAccess.update?.(argsFor(admin))).toBe(false);
    expect(await collectionAccess.delete?.(argsFor(admin))).toBe(false);
    expect(await collectionAccess.readVersions?.(argsFor(admin))).toBe(false);
    expect(await collectionAccess.unlock?.(argsFor(admin))).toBe(false);

    const authAccess = createAuthCollectionAccess({
      read: isAdministratorAccess,
    });
    expect(authAccess.admin?.(argsFor(admin))).toBe(false);
    expect(await authAccess.unlock?.(argsFor(admin))).toBe(false);

    const globalAccess = createGlobalAccess({ read: isAdministratorAccess });
    expect(await globalAccess.read?.(argsFor(admin))).toBe(true);
    expect(await globalAccess.update?.(argsFor(admin))).toBe(false);
    expect(await globalAccess.readVersions?.(argsFor(admin))).toBe(false);
  });

  it('wraps collections and globals with deny-by-default fallbacks', async () => {
    const admin = reqForUser({ id: 1, roles: ['administrator'] }).req;

    const wrappedCollection = withDefaultDenyCollectionAccess({
      slug: 'sample',
      fields: [],
      access: { read: isAdministratorAccess },
    } satisfies CollectionConfig);
    expect(wrappedCollection.lockDocuments).toBe(false);
    expect(await wrappedCollection.access?.read?.(argsFor(admin))).toBe(true);
    expect(await wrappedCollection.access?.create?.(argsFor(admin))).toBe(
      false,
    );
    expect(await wrappedCollection.access?.readVersions?.(argsFor(admin))).toBe(
      false,
    );
    expect(await wrappedCollection.access?.unlock?.(argsFor(admin))).toBe(
      false,
    );

    const wrappedAuthCollection = withDefaultDenyCollectionAccess({
      slug: 'auth-sample',
      auth: true,
      fields: [],
    } satisfies CollectionConfig);
    expect(wrappedAuthCollection.lockDocuments).toBe(false);
    expect(wrappedAuthCollection.access?.admin?.(argsFor(admin))).toBe(false);
    expect(await wrappedAuthCollection.access?.read?.(argsFor(admin))).toBe(
      false,
    );

    const wrappedGlobal = withDefaultDenyGlobalAccess({
      slug: 'global-sample',
      fields: [],
    } satisfies GlobalConfig);
    expect(wrappedGlobal.lockDocuments).toBe(false);
    expect(await wrappedGlobal.access?.read?.(argsFor(admin))).toBe(false);
    expect(await wrappedGlobal.access?.update?.(argsFor(admin))).toBe(false);
    expect(await wrappedGlobal.access?.readVersions?.(argsFor(admin))).toBe(
      false,
    );
  });

  it('hides collections from admin navigation unless user has an allowed role', () => {
    const isHidden = hideFromAdminUnlessRoles([
      'administrator',
      'team-manager',
    ]);

    expect(isHidden({ user: { roles: ['administrator'] } })).toBe(false);
    expect(isHidden({ user: { roles: ['member', 'team-manager'] } })).toBe(
      false,
    );
    expect(isHidden({ user: { roles: ['director'] } })).toBe(true);
    expect(isHidden({ user: { roles: ['editor'] } })).toBe(true);
    expect(isHidden({ user: { roles: ['treasurer'] } })).toBe(true);
    expect(isHidden({ user: { roles: ['member'] } })).toBe(true);
    expect(isHidden({ user: null })).toBe(true);
  });

  it('scopes editorial update/delete access to own records for editor and allows administrators', async () => {
    const ownerOrAdmin = (req: PayloadRequest) =>
      allowEditorialOwnerOrAdmin('owner')(argsFor(req));

    expect(await ownerOrAdmin(reqForUser(null).req)).toBe(false);
    expect(await ownerOrAdmin(reqForUser({ id: 1, roles: [] }).req)).toBe(
      false,
    );
    expect(
      await ownerOrAdmin(reqForUser({ id: 1, roles: ['unknown'] }).req),
    ).toBe(false);
    expect(
      await ownerOrAdmin(reqForUser({ id: 1, roles: ['member'] }).req),
    ).toBe(false);
    expect(
      await ownerOrAdmin(reqForUser({ id: 1, roles: ['director'] }).req),
    ).toBe(false);
    expect(
      await ownerOrAdmin(reqForUser({ id: 1, roles: ['treasurer'] }).req),
    ).toBe(false);
    expect(
      await ownerOrAdmin(reqForUser({ id: 1, roles: ['team-manager'] }).req),
    ).toBe(false);
    expect(await ownerOrAdmin(reqForUser({ roles: ['editor'] }).req)).toBe(
      false,
    );

    expect(
      await ownerOrAdmin(reqForUser({ id: 1, roles: ['administrator'] }).req),
    ).toBe(true);
    expect(
      await ownerOrAdmin(
        reqForUser(
          { id: 1, roles: [] },
          { grantRoles: ['editor', 'administrator'] },
        ).req,
      ),
    ).toBe(true);
    expect(
      await ownerOrAdmin(reqForUser({ id: 2, roles: ['editor'] }).req),
    ).toEqual({
      owner: { equals: 2 },
    });
    expect(
      await ownerOrAdmin(
        reqForUser({ id: 3, roles: ['member', 'editor'] }).req,
      ),
    ).toEqual({
      owner: { equals: 3 },
    });
  });

  it('evaluates active linked player access and caches per request context', async () => {
    const readBookingsAccess = (req: PayloadRequest) =>
      allowRolesOrActivePlayer(['administrator', 'treasurer'])(argsFor(req));

    expect(await readBookingsAccess(reqForUser(null).req)).toBe(false);
    expect(await readBookingsAccess(reqForUser({ id: 1, roles: [] }).req)).toBe(
      false,
    );
    expect(
      await readBookingsAccess(reqForUser({ id: 1, roles: ['unknown'] }).req),
    ).toBe(false);
    expect(
      await readBookingsAccess(reqForUser({ roles: ['member'] }).req),
    ).toBe(false);

    const treasurer = reqForUser(
      { id: 2, roles: ['treasurer'] },
      { countTotalDocs: 0 },
    );
    expect(await readBookingsAccess(treasurer.req)).toBe(true);
    expect(treasurer.count).not.toHaveBeenCalled();

    const noPayload = reqForUser({ id: 3, roles: ['member'] });
    expect(await readBookingsAccess(noPayload.req)).toBe(false);

    const activePlayer = reqForUser(
      { id: 4, roles: ['member'] },
      { countTotalDocs: 1 },
    );
    expect(await readBookingsAccess(activePlayer.req)).toBe(true);
    expect(await readBookingsAccess(activePlayer.req)).toBe(true);
    expect(activePlayer.count).toHaveBeenCalledTimes(1);
    expect(activePlayer.count).toHaveBeenCalledWith({
      collection: 'players',
      overrideAccess: true,
      req: activePlayer.req,
      where: {
        and: [{ user: { equals: 4 } }, { status: { equals: 'active' } }],
      },
    });

    const inactivePlayer = reqForUser(
      { id: 5, roles: ['member'] },
      { countTotalDocs: 0 },
    );
    expect(await isActiveLinkedPlayer(inactivePlayer.req)).toBe(false);
    expect(inactivePlayer.count).toHaveBeenCalledTimes(1);
  });

  it('enforces field-level administrator and self-or-administrator checks', async () => {
    expect(
      await isAdministratorField(
        reqForUser({ id: 1, roles: ['administrator'] }),
      ),
    ).toBe(true);
    expect(
      await isAdministratorField(
        reqForUser({ id: 2, roles: ['editor', 'member'] }),
      ),
    ).toBe(false);

    expect(
      await isDirectorField(reqForUser({ id: 1, roles: ['director'] })),
    ).toBe(true);
    expect(
      await isDirectorField(reqForUser({ id: 2, roles: ['team-manager'] })),
    ).toBe(false);

    expect(
      await isSelfOrDirectorField({
        ...reqForUser({ id: 1, roles: ['administrator'] }),
        doc: { id: 99 },
      }),
    ).toBe(true);
    expect(
      await isSelfOrDirectorField({
        ...reqForUser({ id: 1, roles: ['director'] }),
        doc: { id: 99 },
      }),
    ).toBe(true);
    expect(
      await isSelfOrDirectorField({
        ...reqForUser({ id: 5, roles: ['member'] }),
        doc: { id: 5 },
      }),
    ).toBe(true);
    expect(
      await isSelfOrDirectorField({
        ...reqForUser({ id: 5, roles: ['member'] }),
        id: 5,
      }),
    ).toBe(true);
    expect(
      await isSelfOrDirectorField({
        ...reqForUser({ id: 5, roles: ['member'] }),
        doc: { id: 6 },
      }),
    ).toBe(false);
    expect(
      await isSelfOrDirectorField({
        ...reqForUser(null),
        doc: { id: 5 },
      }),
    ).toBe(false);
  });

  it('limits directors to reading and onboarding non-admin users while keeping updates self-only', async () => {
    expect(await allowUsersRead(reqForUser(null).req)).toBe(false);
    expect(
      await allowUsersRead(reqForUser({ id: 1, roles: ['unknown'] }).req),
    ).toBe(false);
    expect(await allowUsersRead(reqForUser({ id: 1, roles: [] }).req)).toBe(
      false,
    );
    expect(await allowUsersRead(reqForUser({ roles: ['member'] }).req)).toBe(
      false,
    );
    expect(
      await allowUsersRead(reqForUser({ id: 1, roles: ['administrator'] }).req),
    ).toBe(true);
    expect(
      await allowUsersRead(reqForUser({ id: 2, roles: ['director'] }).req),
    ).toBe(true);
    expect(
      await allowUsersRead(
        reqForUser({ id: 3, roles: ['treasurer', 'member'] }).req,
      ),
    ).toEqual({
      id: { equals: 3 },
    });
    expect(
      await allowUsersRead(reqForUser({ id: 5, roles: ['member'] }).req),
    ).toEqual({
      id: { equals: 5 },
    });

    expect(
      await allowUsersCreate({ ...reqForUser(null), data: {} } as never),
    ).toBe(false);
    expect(
      await allowUsersCreate({
        ...reqForUser({ id: 5, roles: ['member'] }),
        data: { roles: ['member'] },
      } as never),
    ).toBe(false);
    expect(
      await allowUsersCreate({
        ...reqForUser({ id: 1, roles: ['administrator'] }),
        data: { roles: ['administrator'] },
      } as never),
    ).toBe(true);
    expect(
      await allowUsersCreate({
        ...reqForUser({ id: 2, roles: ['director'] }),
        data: { roles: ['member', 'editor'] },
      } as never),
    ).toBe(true);
    expect(
      await allowUsersCreate({
        ...reqForUser({ id: 2, roles: ['director'] }),
        data: { roles: ['administrator'] },
      } as never),
    ).toBe(false);

    expect(
      await allowUsersUpdate(
        reqForUser({ id: 1, roles: ['administrator'] }).req,
      ),
    ).toBe(true);
    expect(
      await allowUsersUpdate(reqForUser({ id: 2, roles: ['director'] }).req),
    ).toEqual({
      id: { equals: 2 },
    });
    expect(
      await canCreateUserRolesField({
        ...reqForUser({ id: 2, roles: ['director'] }),
        data: { roles: ['administrator'] },
      } as never),
    ).toBe(false);
    expect(
      await canCreateUserRolesField({
        ...reqForUser({ id: 2, roles: ['director'] }),
        data: { roles: ['member'] },
      } as never),
    ).toBe(true);
  });
});
