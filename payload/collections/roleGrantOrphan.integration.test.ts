// @vitest-environment node
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  createLocalReq,
  getPayload,
  registerFirstUserOperation,
} from 'payload';
import { sql } from '@payloadcms/db-sqlite';
import { describe, expect, it, vi } from 'vitest';
import { findRoleGrantForUser, getUserGrantRoles } from '../access/roleGrants';
import { reconcileRoleGrants } from '../roleGrants/reconcile';

async function createPayload(directory: string) {
  vi.stubEnv('DATABASE_URI', `file:${join(directory, 'payload.db')}`);
  vi.stubEnv('PAYLOAD_SECRET', 'test-secret');
  execFileSync('npm', ['run', 'migrate'], {
    env: process.env,
    stdio: 'pipe',
  });
  vi.stubEnv('PAYLOAD_MIGRATING', 'true');
  const { default: config } = await import('../../payload.config');
  return getPayload({ config: await config });
}

describe('role grant orphan recovery', () => {
  it('keeps a grant orphaned by failed cleanup unusable and reports it', async () => {
    const directory = mkdtempSync(join(tmpdir(), 'grant-orphan-'));
    const payload = await createPayload(directory);
    try {
      const req = await createLocalReq({}, payload);
      const registered = await registerFirstUserOperation({
        collection: payload.collections.users,
        data: {
          email: 'orphaned@example.test',
          password: 'TestPassword123!',
          // Payload applies the roles default; the form does not send this field.
        } as never,
        req,
      });
      const userId = registered.user?.id;
      if (userId === undefined) {
        throw new Error('Missing registered user');
      }
      await payload.db.drizzle.run(
        sql.raw(
          "CREATE TRIGGER reject_grant_delete BEFORE DELETE ON role_grants BEGIN SELECT RAISE(ABORT, 'test cleanup failure'); END",
        ),
      );
      await expect(
        payload.delete({
          collection: 'users',
          id: userId,
          overrideAccess: true,
        }),
      ).rejects.toThrow();
      await payload.db.drizzle.run(sql.raw('DROP TRIGGER reject_grant_delete'));

      expect(
        (
          await payload.find({
            collection: 'users',
            where: { id: { equals: userId } },
            overrideAccess: true,
          })
        ).totalDocs,
      ).toBe(0);
      const grants = await payload.find({
        collection: 'role-grants',
        depth: 0,
        overrideAccess: true,
      });
      expect(grants.docs).toEqual([expect.objectContaining({ user: null })]);
      expect(await findRoleGrantForUser({ payload, req, userId })).toBeNull();
      expect(await getUserGrantRoles({ payload, req, userId })).toBeNull();

      const reported = await reconcileRoleGrants({ payload, req });
      expect(reported.orphanGrantIds).toHaveLength(1);
      expect(reported.createdGrantIds).toEqual([]);
      expect(await getUserGrantRoles({ payload, req, userId })).toBeNull();

      const cleaned = await reconcileRoleGrants({
        payload,
        req,
        removeOrphans: true,
      });
      expect(cleaned.removedOrphanGrantIds).toEqual(reported.orphanGrantIds);
      expect(
        (
          await payload.find({
            collection: 'role-grants',
            overrideAccess: true,
          })
        ).totalDocs,
      ).toBe(0);
    } finally {
      await payload.destroy();
      vi.unstubAllEnvs();
      rmSync(directory, { recursive: true, force: true });
    }
  }, 120_000);
});
