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
      const result = await registerFirstUserOperation({
        collection: payload.collections.users,
        data: {
          email: 'first@example.test',
          password: 'TestPassword123!',
          // Payload applies the roles default; the form does not send this field.
        } as never,
        req,
      });
      expect(result.user?.roles).toEqual(['administrator']);
      const grants = await payload.find({
        collection: 'role-grants',
        depth: 0,
        overrideAccess: true,
      });
      expect(grants.docs).toEqual([
        expect.objectContaining({
          user: result.user?.id,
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
