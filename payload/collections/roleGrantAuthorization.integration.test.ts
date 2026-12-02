// @vitest-environment node
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createLocalReq, getPayload } from 'payload';
import { sql } from '@payloadcms/db-sqlite';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { reconcileRoleGrants } from '../roleGrants/reconcile';

const directory = mkdtempSync(join(tmpdir(), 'goldgetters-role-auth-'));
// Assigned by the asynchronous integration setup.
// eslint-disable-next-line functional/no-let
let payload: Awaited<ReturnType<typeof getPayload>>;

async function authWithToken(token: string) {
  return payload.auth({
    canSetHeaders: false,
    headers: new Headers({
      Cookie: `${payload.config.cookiePrefix}-token=${token}`,
      'Sec-Fetch-Site': 'same-origin',
    }),
  });
}

describe('grant-based authorization', () => {
  beforeAll(async () => {
    vi.stubEnv('DATABASE_URI', `file:${join(directory, 'payload.db')}`);
    vi.stubEnv('PAYLOAD_SECRET', 'test-secret');
    execFileSync('npm', ['run', 'migrate'], {
      env: process.env,
      stdio: 'pipe',
    });
    vi.stubEnv('PAYLOAD_MIGRATING', 'true');
    const { default: config } = await import('../../payload.config');
    payload = await getPayload({ config: await config });
  }, 120_000);

  afterAll(async () => {
    if (payload) {
      await payload.destroy();
    }
    vi.unstubAllEnvs();
    rmSync(directory, { recursive: true, force: true });
  });

  it('applies edits and revocations from grants, ignoring stale role data', async () => {
    const admin = await payload.create({
      collection: 'users',
      overrideAccess: true,
      data: {
        email: 'grant-admin@example.test',
        password: 'TestPassword123!',
        roles: ['administrator'],
      },
    });
    const target = await payload.create({
      collection: 'users',
      overrideAccess: true,
      data: {
        email: 'grant-target@example.test',
        password: 'TestPassword123!',
        roles: ['member'],
      },
    });
    const director = await payload.create({
      collection: 'users',
      overrideAccess: true,
      data: {
        email: 'grant-director@example.test',
        password: 'TestPassword123!',
        roles: ['director'],
      },
    });

    const targetLogin = await payload.login({
      collection: 'users',
      data: {
        email: 'grant-target@example.test',
        password: 'TestPassword123!',
      },
    });
    const targetToken = targetLogin.token;
    if (!targetToken) {
      throw new Error('Missing login token');
    }

    expect((await authWithToken(targetToken)).user?.roles).toEqual(['member']);
    await expect(
      payload.find({
        collection: 'news',
        overrideAccess: false,
        user: (await authWithToken(targetToken)).user ?? undefined,
      }),
    ).rejects.toThrow();

    const updated = await payload.update({
      collection: 'users',
      id: target.id,
      data: { roles: ['editor'] },
      overrideAccess: false,
      user: admin,
    });
    expect(updated.roles).toEqual(['editor']);
    const editedGrant = await payload.find({
      collection: 'role-grants',
      where: { user: { equals: target.id } },
      overrideAccess: true,
    });
    expect(editedGrant.docs[0]?.roles).toEqual(['editor']);

    const editedSession = await authWithToken(targetToken);
    expect(editedSession.user?.roles).toEqual(['editor']);
    await expect(
      payload.find({
        collection: 'news',
        overrideAccess: false,
        user: editedSession.user ?? undefined,
      }),
    ).resolves.toBeDefined();

    await payload.update({
      collection: 'users',
      id: target.id,
      data: { roles: ['member'] },
      overrideAccess: false,
      user: admin,
    });
    const revokedGrant = await payload.find({
      collection: 'role-grants',
      where: { user: { equals: target.id } },
      overrideAccess: true,
    });
    expect(revokedGrant.docs[0]?.roles).toEqual(['member']);
    expect((await authWithToken(targetToken)).user?.roles).toEqual(['member']);

    await expect(
      payload.find({
        collection: 'news',
        overrideAccess: false,
        user: { ...target, roles: ['administrator'] },
      }),
    ).rejects.toThrow();
    const staleAdminUpdate = await payload.update({
      collection: 'users',
      id: target.id,
      data: { roles: ['administrator'] },
      overrideAccess: false,
      user: { ...target, roles: ['administrator'] },
    });
    expect(staleAdminUpdate.roles).toEqual(['member']);

    await payload.delete({
      collection: 'role-grants',
      where: { user: { equals: target.id } },
      overrideAccess: true,
    });
    expect((await authWithToken(targetToken)).user?.roles).toEqual([]);
    await expect(
      payload.find({
        collection: 'news',
        overrideAccess: false,
        user: (await authWithToken(targetToken)).user ?? undefined,
      }),
    ).rejects.toThrow();

    const req = await createLocalReq({}, payload);
    const reportedMissing = await reconcileRoleGrants({
      payload,
      req,
    });
    expect(reportedMissing.createdGrantIds).toEqual([]);
    expect(reportedMissing.missingUserIds).toEqual([String(target.id)]);

    await reconcileRoleGrants({
      createMissingFromUsers: true,
      payload,
      req,
    });
    expect(
      (
        await payload.find({
          collection: 'role-grants',
          where: { user: { equals: target.id } },
          overrideAccess: true,
        })
      ).docs[0]?.roles,
    ).toEqual(['member']);
    expect((await authWithToken(targetToken)).user?.roles).toEqual(['member']);

    await expect(
      payload.create({
        collection: 'users',
        data: {
          email: 'director-admin@example.test',
          password: 'TestPassword123!',
          roles: ['administrator'],
        },
        overrideAccess: false,
        user: director,
      }),
    ).rejects.toThrow();
    const directorUser = await payload.create({
      collection: 'users',
      data: {
        email: 'director-created@example.test',
        password: 'TestPassword123!',
        roles: ['member'],
      },
      overrideAccess: false,
      user: director,
    });
    expect(
      (
        await payload.find({
          collection: 'role-grants',
          where: { user: { equals: directorUser.id } },
          overrideAccess: true,
        })
      ).docs[0]?.roles,
    ).toEqual(['member']);

    await expect(
      payload.update({
        collection: 'users',
        id: directorUser.id,
        data: { roles: ['editor'] },
        overrideAccess: false,
        user: director,
      }),
    ).rejects.toThrow();

    const directorSelfUpdate = await payload.update({
      collection: 'users',
      id: director.id,
      data: { displayName: 'Club Director', roles: ['administrator'] },
      overrideAccess: false,
      user: director,
    });
    expect(directorSelfUpdate.displayName).toBe('Club Director');
    expect(directorSelfUpdate.roles).toEqual(['director']);
    expect(
      (
        await payload.find({
          collection: 'role-grants',
          where: { user: { equals: director.id } },
          overrideAccess: true,
        })
      ).docs[0]?.roles,
    ).toEqual(['director']);

    const secondAdmin = await payload.create({
      collection: 'users',
      overrideAccess: true,
      data: {
        email: 'grant-admin-two@example.test',
        password: 'TestPassword123!',
        roles: ['administrator'],
      },
    });
    const secondLogin = await payload.login({
      collection: 'users',
      data: {
        email: 'grant-admin-two@example.test',
        password: 'TestPassword123!',
      },
    });
    if (!secondLogin.token) {
      throw new Error('Missing second token');
    }
    await payload.delete({
      collection: 'role-grants',
      where: { user: { equals: secondAdmin.id } },
      overrideAccess: true,
    });
    const missingGrantSession = await authWithToken(secondLogin.token);
    expect(missingGrantSession.user?.roles).toEqual([]);
    await expect(
      payload.find({
        collection: 'users',
        overrideAccess: false,
        user: missingGrantSession.user ?? undefined,
      }),
    ).rejects.toThrow();
  }, 120_000);

  it('rolls back the user role edit when grant synchronization fails', async () => {
    const admin = await payload.create({
      collection: 'users',
      overrideAccess: true,
      data: {
        email: 'sync-admin@example.test',
        password: 'TestPassword123!',
        roles: ['administrator'],
      },
    });
    const target = await payload.create({
      collection: 'users',
      overrideAccess: true,
      data: {
        email: 'sync-target@example.test',
        password: 'TestPassword123!',
        roles: ['member'],
      },
    });
    await payload.db.drizzle.run(
      sql.raw(
        "CREATE TRIGGER reject_grant_update BEFORE UPDATE ON role_grants BEGIN SELECT RAISE(ABORT, 'test grant update failure'); END",
      ),
    );
    await expect(
      payload.update({
        collection: 'users',
        id: target.id,
        data: { roles: ['editor'] },
        overrideAccess: false,
        user: admin,
      }),
    ).rejects.toThrow();
    await payload.db.drizzle.run(sql.raw('DROP TRIGGER reject_grant_update'));

    expect(
      (
        await payload.findByID({
          collection: 'users',
          id: target.id,
          overrideAccess: true,
        })
      ).roles,
    ).toEqual(['member']);
    expect(
      (
        await payload.find({
          collection: 'role-grants',
          where: { user: { equals: target.id } },
          overrideAccess: true,
        })
      ).docs[0]?.roles,
    ).toEqual(['member']);
  }, 120_000);

  it('projects grant roles on user reads and syncs drifted snapshots when an admin saves roles', async () => {
    const admin = await payload.create({
      collection: 'users',
      overrideAccess: true,
      data: {
        email: 'drift-admin@example.test',
        password: 'TestPassword123!',
        roles: ['administrator'],
      },
    });
    const target = await payload.create({
      collection: 'users',
      overrideAccess: true,
      data: {
        email: 'drift-target@example.test',
        password: 'TestPassword123!',
        roles: ['member'],
      },
    });

    await payload.db.drizzle.run(
      sql.raw(`UPDATE users SET roles = '["editor"]' WHERE id = ${target.id}`),
    );

    const projected = await payload.findByID({
      collection: 'users',
      id: target.id,
      overrideAccess: false,
      user: admin,
    });
    expect(projected.roles).toEqual(['member']);

    await payload.update({
      collection: 'users',
      id: target.id,
      data: { roles: ['editor'] },
      overrideAccess: false,
      user: admin,
    });

    const syncedGrant = await payload.find({
      collection: 'role-grants',
      where: { user: { equals: target.id } },
      overrideAccess: true,
    });
    expect(syncedGrant.docs[0]?.roles).toEqual(['editor']);
  }, 120_000);
});
