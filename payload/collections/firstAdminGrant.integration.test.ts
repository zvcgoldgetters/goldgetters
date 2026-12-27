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
import { describe, expect, it, vi } from 'vitest';
import { provisionFirstAdministrator } from '../auth/provision';

describe('first administrator grant', () => {
  it('registers the first administrator without a supplied role', async () => {
    const directory = mkdtempSync(join(tmpdir(), 'first-admin-grant-'));
    vi.stubEnv('DATABASE_URI', `file:${join(directory, 'payload.db')}`);
    vi.stubEnv('PAYLOAD_SECRET', 'test-secret');
    execFileSync('npm', ['run', 'migrate'], {
      env: process.env,
      stdio: 'pipe',
    });
    vi.stubEnv('PAYLOAD_MIGRATING', 'true');
    const { default: config } = await import('../../payload.config');
    const payload = await getPayload({ config: await config });
    try {
      const req = await createLocalReq({}, payload);
      await expect(
        registerFirstUserOperation({
          collection: payload.collections.users,
          data: {
            email: 'intruder@example.test',
            password: 'ignored',
            roles: ['administrator'],
          },
          req,
        }),
      ).rejects.toThrow();
      expect(
        (await payload.find({ collection: 'users', overrideAccess: true }))
          .totalDocs,
      ).toBe(0);
      const client = (
        payload.db as unknown as import('@payloadcms/db-sqlite').SQLiteAdapter
      ).client;
      await client.execute(
        "CREATE TRIGGER reject_initial_grant BEFORE INSERT ON role_grants BEGIN SELECT RAISE(ABORT, 'test grant failure'); END",
      );
      await expect(
        provisionFirstAdministrator(payload, 'first@example.test'),
      ).rejects.toThrow();
      expect(
        (await payload.find({ collection: 'users', overrideAccess: true }))
          .totalDocs,
      ).toBe(0);
      await client.execute('DROP TRIGGER reject_initial_grant');
      const results = await Promise.all([
        provisionFirstAdministrator(payload, 'first@example.test'),
        provisionFirstAdministrator(payload, 'second@example.test'),
      ]);
      expect(results.filter(Boolean)).toHaveLength(1);
      const users = await payload.find({
        collection: 'users',
        overrideAccess: true,
      });
      expect(users.totalDocs).toBe(1);
      const first = users.docs[0];
      expect(first.roles).toEqual(['administrator']);
      expect(
        await provisionFirstAdministrator(payload, 'third@example.test'),
      ).toBe(false);
      const grants = await payload.find({
        collection: 'role-grants',
        depth: 0,
        overrideAccess: true,
      });
      expect(grants.docs).toEqual([
        expect.objectContaining({
          user: first.id,
          roles: ['administrator'],
        }),
      ]);
    } finally {
      await payload.destroy();
      vi.unstubAllEnvs();
      rmSync(directory, { recursive: true, force: true });
    }
  }, 120_000);
});
