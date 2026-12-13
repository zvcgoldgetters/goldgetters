import type {
  CollectionAfterChangeHook,
  CollectionAfterDeleteHook,
  CollectionAfterOperationHook,
  CollectionAfterReadHook,
  CollectionBeforeChangeHook,
  CollectionBeforeDeleteHook,
  CollectionBeforeOperationHook,
  CollectionBeforeValidateHook,
  CollectionConfig,
  JSONFieldValidation,
  PayloadRequest,
  TypeWithID,
} from 'payload';
import {
  allowUsersCreate,
  allowUsersRead,
  allowUsersUpdate,
  canCreateUserRolesField,
  createAuthCollectionAccess,
  canAccessAdmin,
  hideFromAdminUnlessRoles,
  isAdministrator,
  isAdministratorField,
  isSelfOrDirectorField,
  isUserRole,
  requestHasRole,
  type UserRole,
  userRoles,
} from '../access/roles';
import { clearRequestRoles } from '../access/requestRoles';
import { findRoleGrantForUser } from '../access/roleGrants';
import { grantRolesStrategy } from '../auth/grantRoles';

type UserDoc = TypeWithID & {
  id: number;
  roles: UserRole[];
};

const allowRolesWriteByReq = new WeakMap<object, boolean>();
const pendingRoleSyncByReq = new WeakSet<object>();

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isUsersRoleWriteAllowed(req: unknown): boolean {
  return (
    typeof req === 'object' &&
    req !== null &&
    allowRolesWriteByReq.get(req) === true
  );
}

function omitRolesField(
  data: Record<string, unknown>,
): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(data).filter(([key]) => key !== 'roles'),
  );
}

const trackAuthorizedRolesWriteBeforeOperation: CollectionBeforeOperationHook =
  async (hookArg) => {
    const operationName = Reflect.get(hookArg, 'operation');
    if (operationName === 'update' || operationName === 'updateByID') {
      const rawData: unknown = Reflect.get(hookArg.args, 'data');
      const hasRolesInput =
        isPlainRecord(rawData) &&
        Object.prototype.hasOwnProperty.call(rawData, 'roles') &&
        rawData.roles !== undefined;
      const canWriteRoles =
        Boolean(
          hookArg.overrideAccess ?? Reflect.get(hookArg.args, 'overrideAccess'),
        ) || (await requestHasRole(hookArg.req, 'administrator'));
      allowRolesWriteByReq.set(hookArg.req, hasRolesInput && canWriteRoles);
    } else {
      allowRolesWriteByReq.delete(hookArg.req);
    }

    return hookArg.args;
  };

const stripSnapshotRolesBeforeValidate: CollectionBeforeValidateHook = ({
  data,
  operation,
  req,
}) => {
  if (
    operation === 'update' &&
    isPlainRecord(data) &&
    !isUsersRoleWriteAllowed(req)
  ) {
    return omitRolesField(data);
  }

  return data;
};

/**
 * The normal first-user form submits the roles default. The first account must
 * be able to administer the installation, so the first user always ends up
 * with the administrator role: an existing administrator selection is kept,
 * otherwise the submitted/default roles are replaced with administrator.
 */
const bootstrapFirstUserAdministratorBeforeValidate: CollectionBeforeValidateHook =
  async ({ data, operation, req }) => {
    if (
      operation !== 'create' ||
      req.context.skipFirstUserBootstrap === true ||
      !isPlainRecord(data)
    ) {
      return data;
    }

    const existingUsers = await req.payload.count({
      collection: 'users',
      overrideAccess: true,
      req,
    });
    if (existingUsers.totalDocs > 0) {
      return data;
    }

    const submittedRoles = data.roles;
    return Array.isArray(submittedRoles) &&
      submittedRoles.includes('administrator')
      ? data
      : { ...data, roles: ['administrator'] };
  };

const clearRolesWriteTrackingAfterOperation: CollectionAfterOperationHook = ({
  req,
  result,
}) => {
  allowRolesWriteByReq.delete(req);
  pendingRoleSyncByReq.delete(req);
  return result;
};

const markPendingRoleSyncBeforeChange: CollectionBeforeChangeHook = ({
  data,
  operation,
  req,
}) => {
  if (
    operation === 'update' &&
    req.context.skipRoleGrantSync !== true &&
    isUsersRoleWriteAllowed(req)
  ) {
    pendingRoleSyncByReq.add(req);
  }
  return data;
};

function hasUniqueValidRoles(value: unknown): value is UserRole[] {
  if (!Array.isArray(value) || value.length === 0) {
    return false;
  }

  return (
    value.every(isUserRole) && new Set<UserRole>(value).size === value.length
  );
}

const validateUserRoles: JSONFieldValidation = (value, options) => {
  if (
    options.operation === 'update' &&
    value === undefined &&
    !isUsersRoleWriteAllowed(options.req)
  ) {
    return true;
  }

  if (!Array.isArray(value) || value.length === 0) {
    return 'At least one valid role is required.';
  }

  return hasUniqueValidRoles(value)
    ? true
    : 'Roles must be unique valid role values.';
};

const pendingGrantDeletes = new WeakMap<object, Map<string, number | string>>();
const rememberRoleGrantBeforeDelete: CollectionBeforeDeleteHook = async ({
  id,
  req,
}) => {
  const grants = await req.payload.find({
    collection: 'role-grants',
    where: { user: { equals: id } },
    limit: 1,
    depth: 0,
    overrideAccess: true,
    req,
  });
  const grant = grants.docs.at(0);
  if (grant) {
    const pending =
      pendingGrantDeletes.get(req) ?? new Map<string, number | string>();
    pendingGrantDeletes.set(req, new Map([...pending, [String(id), grant.id]]));
  }
};
const removeRoleGrantAfterDelete: CollectionAfterDeleteHook<UserDoc> = async ({
  id,
  req,
  doc,
}) => {
  const pending = pendingGrantDeletes.get(req);
  const grantId = pending?.get(String(id));
  if (pending) {
    pendingGrantDeletes.set(
      req,
      new Map([...pending].filter(([key]) => key !== String(id))),
    );
  }
  if (grantId !== undefined) {
    await req.payload.delete({
      collection: 'role-grants',
      id: grantId,
      overrideAccess: true,
      req,
    });
  }
  return doc;
};
const restoreUserRoles = async ({
  id,
  req,
  roles,
}: {
  id: number | string;
  req: PayloadRequest;
  roles: UserRole[];
}) => {
  await req.payload.update({
    collection: 'users',
    id,
    data: { roles },
    overrideAccess: true,
    req,
    context: { ...req.context, skipRoleGrantSync: true },
  });
};

const projectGrantRolesAfterRead: CollectionAfterReadHook<UserDoc> = async ({
  doc,
  req,
}) => {
  if (
    req.context.skipRoleGrantProjection === true ||
    pendingRoleSyncByReq.has(req) ||
    doc.id === undefined
  ) {
    return doc;
  }

  const grant = await findRoleGrantForUser({
    payload: req.payload,
    req,
    userId: doc.id,
  }).catch(() => null);
  if (!grant) {
    return doc;
  }

  return {
    ...doc,
    roles: grant.roles,
  };
};

const syncRoleGrantAfterChange: CollectionAfterChangeHook<UserDoc> = async ({
  doc,
  operation,
  previousDoc,
  req,
}) => {
  if (operation === 'create') {
    if (req.context.skipRoleGrantBootstrap) {
      return doc;
    }
    await req.payload.create({
      collection: 'role-grants',
      data: { user: doc.id, roles: doc.roles },
      overrideAccess: true,
      req,
    });
    clearRequestRoles(req);
    return doc;
  }

  if (
    operation !== 'update' ||
    req.context.skipRoleGrantSync === true ||
    !isUsersRoleWriteAllowed(req)
  ) {
    pendingRoleSyncByReq.delete(req);
    return doc;
  }

  pendingRoleSyncByReq.delete(req);

  const grant = await findRoleGrantForUser({
    payload: req.payload,
    req,
    userId: doc.id,
  });
  if (grant && JSON.stringify(grant.roles) === JSON.stringify(doc.roles)) {
    return doc;
  }

  try {
    if (grant) {
      await req.payload.update({
        collection: 'role-grants',
        id: grant.id,
        data: { roles: doc.roles },
        overrideAccess: true,
        req,
      });
    } else {
      await req.payload.create({
        collection: 'role-grants',
        data: { user: doc.id, roles: doc.roles },
        overrideAccess: true,
        req,
      });
    }
  } catch (error) {
    const rollbackRoles: unknown = grant?.roles ?? previousDoc.roles;
    if (hasUniqueValidRoles(rollbackRoles)) {
      await restoreUserRoles({
        id: doc.id,
        roles: rollbackRoles,
        req,
      });
    }
    throw error;
  }

  clearRequestRoles(req);
  return doc;
};

export const Users: CollectionConfig = {
  slug: 'users',
  admin: {
    useAsTitle: 'email',
    defaultColumns: ['email', 'roles'],
    hidden: hideFromAdminUnlessRoles(['administrator', 'director']),
  },
  access: createAuthCollectionAccess({
    admin: canAccessAdmin,
    read: allowUsersRead,
    create: allowUsersCreate,
    update: allowUsersUpdate,
    delete: isAdministrator,
    unlock: isAdministrator,
  }),
  hooks: {
    beforeDelete: [rememberRoleGrantBeforeDelete],
    afterDelete: [removeRoleGrantAfterDelete],
    afterRead: [projectGrantRolesAfterRead],
    afterChange: [syncRoleGrantAfterChange],
    beforeOperation: [trackAuthorizedRolesWriteBeforeOperation],
    beforeValidate: [
      bootstrapFirstUserAdministratorBeforeValidate,
      stripSnapshotRolesBeforeValidate,
    ],
    beforeChange: [markPendingRoleSyncBeforeChange],
    afterOperation: [clearRolesWriteTrackingAfterOperation],
  },
  endpoints: [
    {
      path: '/refresh-token',
      method: 'post',
      handler: () =>
        Response.json({ error: 'Please sign in again.' }, { status: 403 }),
    },
  ],
  auth: {
    cookies: { secure: process.env.NODE_ENV === 'production' },
    disableLocalStrategy: {
      enableFields: true,
    },
    strategies: [grantRolesStrategy],
  },
  fields: [
    {
      name: 'roles',
      type: 'json',
      admin: {
        components: {
          Cell: '/payload/components/UserRolesCell#UserRolesCell',
          Field: '/payload/components/UserRolesField#UserRolesField',
        },
      },
      defaultValue: ['member'],
      required: true,
      saveToJWT: true,
      jsonSchema: {
        fileMatch: ['a://b/user-roles.json'],
        schema: {
          items: {
            enum: [...userRoles],
            type: 'string',
          },
          type: 'array',
          uniqueItems: true,
        },
        uri: 'a://b/user-roles.json',
      },
      validate: validateUserRoles,
      access: {
        create: canCreateUserRolesField,
        read: isSelfOrDirectorField,
        update: isAdministratorField,
      },
    },
    { name: 'displayName', type: 'text' },
  ],
};
