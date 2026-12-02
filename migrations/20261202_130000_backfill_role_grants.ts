import type { MigrateDownArgs, MigrateUpArgs } from '@payloadcms/db-sqlite';
import { isUserRole } from '../payload/access/roles';

// Run with role edits quiesced. Re-runs never overwrite existing grants.
export async function up({ payload, req }: MigrateUpArgs): Promise<void> {
  const users = await payload.find({
    collection: 'users',
    context: { ...req.context, skipRoleGrantProjection: true },
    pagination: false,
    depth: 0,
    overrideAccess: true,
    req,
  });
  const grants = await payload.find({
    collection: 'role-grants',
    pagination: false,
    depth: 0,
    overrideAccess: true,
    req,
  });
  const byUser = new Map(
    grants.docs.map((grant) => [
      grant.user !== null && typeof grant.user === 'object'
        ? grant.user.id
        : grant.user,
      grant,
    ]),
  );
  for (const user of users.docs) {
    if (
      !Array.isArray(user.roles) ||
      user.roles.length === 0 ||
      !user.roles.every(isUserRole) ||
      new Set(user.roles).size !== user.roles.length
    ) {
      throw new Error(
        `Invalid roles for user ${user.id}; reconcile before migration.`,
      );
    }
    const existing = byUser.get(user.id);
    if (
      existing &&
      JSON.stringify(existing.roles) !== JSON.stringify(user.roles)
    ) {
      throw new Error(
        `Role grant differs for user ${user.id}; reconcile before migration.`,
      );
    }
  }
  if (
    grants.docs.some(
      (grant) =>
        !users.docs.some(
          (user) =>
            user.id ===
            (grant.user !== null && typeof grant.user === 'object'
              ? grant.user.id
              : grant.user),
        ),
    )
  ) {
    throw new Error('Orphan role grant found; reconcile before migration.');
  }
  for (const user of users.docs) {
    if (!byUser.has(user.id)) {
      await payload.create({
        collection: 'role-grants',
        data: { user: user.id, roles: user.roles },
        overrideAccess: true,
        req,
      });
    }
  }
  const result = await payload.find({
    collection: 'role-grants',
    pagination: false,
    depth: 0,
    overrideAccess: true,
    req,
  });
  if (
    result.docs.length !== users.docs.length ||
    users.docs.some(
      (user) =>
        !result.docs.some(
          (grant) =>
            (grant.user !== null && typeof grant.user === 'object'
              ? grant.user.id
              : grant.user) === user.id &&
            JSON.stringify(grant.roles) === JSON.stringify(user.roles),
        ),
    )
  ) {
    throw new Error(
      'Role grant reconciliation failed; retain current role enforcement.',
    );
  }
}

export async function down(_args: MigrateDownArgs): Promise<void> {
  throw new Error(
    'Automatic rollback is disabled to preserve role grants; restore a verified backup.',
  );
}
