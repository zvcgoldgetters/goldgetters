// @vitest-environment node
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createLocalReq, getPayload } from 'payload';
import { sql } from '@payloadcms/db-sqlite';
import { describe, expect, it, vi } from 'vitest';
import { findRoleGrantForUser, getUserGrantRoles } from '../access/roleGrants';
import { requestOtpLogin, verifyOtpLogin } from '../auth/otp';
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

describe('role grant recovery', () => {
  it('repairs a first administrator whose grant creation failed', async () => {
    const directory = mkdtempSync(join(tmpdir(), 'grant-recovery-'));
    const payload = await createPayload(directory);
    try {
      await payload.db.drizzle.run(
        sql.raw(
          "CREATE TRIGGER reject_grant_insert BEFORE INSERT ON role_grants BEGIN SELECT RAISE(ABORT, 'test grant failure'); END",
        ),
      );
      const req = await createLocalReq({}, payload);
      await expect(
        payload.create({
          collection: 'users',
          overrideAccess: true,
          data: { email: 'recovery@example.test', roles: ['administrator'] },
        }),
      ).rejects.toThrow();
      await payload.db.drizzle.run(sql.raw('DROP TRIGGER reject_grant_insert'));

      const users = await payload.find({
        collection: 'users',
        depth: 0,
        overrideAccess: true,
      });
      expect(users.docs).toEqual([
        expect.objectContaining({
          email: 'recovery@example.test',
          roles: ['administrator'],
        }),
      ]);
      expect(
        (
          await payload.find({
            collection: 'role-grants',
            overrideAccess: true,
          })
        ).totalDocs,
      ).toBe(0);

      const reported = await reconcileRoleGrants({ payload, req });
      expect(reported.createdGrantIds).toEqual([]);
      expect(reported.missingUserIds).toEqual([String(users.docs[0].id)]);

      const repaired = await reconcileRoleGrants({
        createMissingFromUsers: true,
        payload,
        req,
      });
      expect(repaired.createdGrantIds).toHaveLength(1);
      const grant = await findRoleGrantForUser({
        payload,
        req,
        userId: users.docs[0].id,
      });
      expect(grant).toEqual(
        expect.objectContaining({ roles: ['administrator'] }),
      );
      expect(
        await getUserGrantRoles({ payload, req, userId: users.docs[0].id }),
      ).toEqual(['administrator']);

      const repeated = await reconcileRoleGrants({ payload, req });
      expect(repeated.createdGrantIds).toEqual([]);

      const otpRequest = await requestOtpLogin({
        email: 'recovery@example.test',
        payload,
        sendEmail: false,
      });
      expect(otpRequest.ok).toBe(true);
      const login = await verifyOtpLogin({
        code: otpRequest.issuedCode ?? '',
        email: 'recovery@example.test',
        payload,
      });
      expect(login.ok).toBe(true);
      if (login.ok) {
        expect(login.user.roles).toEqual(['administrator']);
      }
    } finally {
      await payload.destroy();
      vi.unstubAllEnvs();
      rmSync(directory, { recursive: true, force: true });
    }
  }, 120_000);
});
