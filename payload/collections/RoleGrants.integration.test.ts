// @vitest-environment node
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { getPayload } from 'payload';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { userRoles } from '../access/roles';

const directory = mkdtempSync(join(tmpdir(), 'goldgetters-role-grants-'));
// Assigned by the asynchronous integration setup.
// eslint-disable-next-line functional/no-let
let payload: Awaited<ReturnType<typeof getPayload>>;

describe('additive role grants', () => {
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

  it('stores and updates current roles for existing and newly created users without changing user roles', async () => {
    const existing = await payload.create({
      collection: 'users',
      overrideAccess: true,
      context: { skipRoleGrantBootstrap: true },
      data: {
        email: 'existing@example.test',
        password: 'TestPassword123!',
        roles: ['administrator', 'editor'],
      },
    });
    const added = await payload.create({
      collection: 'users',
      overrideAccess: true,
      context: { skipRoleGrantBootstrap: true },
      data: {
        email: 'new@example.test',
        password: 'TestPassword123!',
        roles: ['member'],
      },
    });
    const first = await payload.create({
      collection: 'role-grants',
      overrideAccess: true,
      data: { user: existing.id, roles: existing.roles },
    });
    const second = await payload.create({
      collection: 'role-grants',
      overrideAccess: true,
      data: { user: added.id, roles: [...userRoles] },
    });
    expect(first.roles).toEqual(['administrator', 'editor']);
    expect(second.roles).toEqual(userRoles);
    const changed = await payload.update({
      collection: 'role-grants',
      id: first.id,
      overrideAccess: true,
      data: { roles: ['member'] },
    });
    expect(changed.roles).toEqual(['member']);
    expect(
      (
        await payload.findByID({
          collection: 'users',
          context: { skipRoleGrantProjection: true },
          id: existing.id,
          overrideAccess: true,
        })
      ).roles,
    ).toEqual(['administrator', 'editor']);
    expect(
      (
        await payload.findByID({
          collection: 'users',
          id: existing.id,
          overrideAccess: true,
        })
      ).roles,
    ).toEqual(['member']);
    await expect(
      payload.create({
        collection: 'role-grants',
        overrideAccess: true,
        data: { user: existing.id, roles: ['member'] },
      }),
    ).rejects.toThrow();
    await expect(
      payload.update({
        collection: 'role-grants',
        id: second.id,
        overrideAccess: true,
        data: { roles: ['invalid'] as unknown as (typeof userRoles)[number][] },
      }),
    ).rejects.toThrow();
    await expect(
      payload.find({ collection: 'role-grants', overrideAccess: false }),
    ).rejects.toThrow();
  }, 30_000);
});
