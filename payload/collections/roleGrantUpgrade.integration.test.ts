// @vitest-environment node
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Migration } from 'payload';
import { describe, expect, it, vi } from 'vitest';
import { migrations } from '../../migrations';
import { requestOtpLogin, verifyOtpLogin } from '../auth/otp';

describe('role grant upgrade', () => {
  it('backfills and reconciles existing roles and deletes grants with their user', async () => {
    const directory = mkdtempSync(
      join(tmpdir(), 'goldgetters-grants-upgrade-'),
    );
    vi.stubEnv('DATABASE_URI', `file:${join(directory, 'payload.db')}`);
    vi.stubEnv('PAYLOAD_SECRET', 'test-secret');
    vi.stubEnv('PAYLOAD_MIGRATING', 'true');
    const { getPayload } = await import('payload');
    const { default: config } = await import('../../payload.config');
    const payload = await getPayload({ config, key: directory });
    try {
      const backfillIndex = migrations.findIndex(
        (migration) =>
          migration.name === '20261202_130000_backfill_role_grants',
      );
      expect(backfillIndex).toBeGreaterThan(0);
      await payload.db.migrate({
        migrations: migrations.slice(
          0,
          backfillIndex,
        ) as unknown as Migration[],
      });
      const first = await payload.create({
        collection: 'users',
        overrideAccess: true,
        context: { skipRoleGrantBootstrap: true },
        data: {
          email: 'legacy-admin@example.test',
          password: 'TestPassword123!',
          roles: ['administrator', 'editor'],
        },
      });
      const second = await payload.create({
        collection: 'users',
        overrideAccess: true,
        context: { skipRoleGrantBootstrap: true },
        data: {
          email: 'legacy-staff@example.test',
          password: 'TestPassword123!',
          roles: ['director', 'team-manager', 'treasurer', 'member'],
        },
      });
      await payload.db.migrate({
        migrations: migrations.slice(backfillIndex) as unknown as Migration[],
      });
      const grants = await payload.find({
        collection: 'role-grants',
        depth: 0,
        pagination: false,
        overrideAccess: true,
      });
      expect(grants.docs).toHaveLength(2);
      const firstRoles: unknown = first.roles;
      const secondRoles: unknown = second.roles;
      expect(grants.docs).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ user: first.id, roles: firstRoles }),
          expect.objectContaining({ user: second.id, roles: secondRoles }),
        ]),
      );
      const { up: backfill } =
        await import('../../migrations/20261202_130000_backfill_role_grants');
      const { createLocalReq } = await import('payload');
      const req = await createLocalReq({}, payload);
      await backfill({ payload, req } as never);
      expect(
        (
          await payload.find({
            collection: 'role-grants',
            pagination: false,
            overrideAccess: true,
          })
        ).totalDocs,
      ).toBe(2);
      const firstGrant = grants.docs.find((grant) => grant.user === first.id);
      if (!firstGrant) {
        throw new Error('Missing migrated grant');
      }
      await payload.update({
        collection: 'role-grants',
        id: firstGrant.id,
        overrideAccess: true,
        data: { roles: ['member'] },
      });
      await expect(backfill({ payload, req } as never)).rejects.toThrow(
        'Role grant differs',
      );
      expect(
        (
          await payload.findByID({
            collection: 'role-grants',
            id: firstGrant.id,
            overrideAccess: true,
          })
        ).roles,
      ).toEqual(['member']);
      const { sql } = await import('@payloadcms/db-sqlite');
      await payload.db.drizzle.run(
        sql.raw(
          `CREATE TRIGGER reject_user_delete BEFORE DELETE ON users WHEN OLD.id = ${second.id} BEGIN SELECT RAISE(ABORT, 'test delete failure'); END`,
        ),
      );
      await expect(
        payload.delete({
          collection: 'users',
          id: second.id,
          overrideAccess: true,
        }),
      ).rejects.toThrow();
      expect(
        (
          await payload.findByID({
            collection: 'users',
            id: second.id,
            overrideAccess: true,
          })
        ).roles,
      ).toEqual(second.roles);
      expect(
        (
          await payload.find({
            collection: 'role-grants',
            where: { user: { equals: second.id } },
            overrideAccess: true,
          })
        ).totalDocs,
      ).toBe(1);
      const otpRequest = await requestOtpLogin({
        email: 'legacy-staff@example.test',
        payload,
        sendEmail: false,
      });
      expect(otpRequest.ok).toBe(true);
      const login = await verifyOtpLogin({
        code: otpRequest.issuedCode ?? '',
        email: 'legacy-staff@example.test',
        payload,
      });
      expect(login.ok).toBe(true);
      if (login.ok) {
        expect(login.user.roles).toEqual(second.roles);
      }
      await payload.db.drizzle.run(sql.raw('DROP TRIGGER reject_user_delete'));
      await payload.delete({
        collection: 'users',
        id: second.id,
        overrideAccess: true,
      });
      expect(
        (
          await payload.find({
            collection: 'role-grants',
            where: { user: { equals: second.id } },
            overrideAccess: true,
          })
        ).totalDocs,
      ).toBe(0);
      expect(
        (
          await payload.find({
            collection: 'role-grants',
            pagination: false,
            overrideAccess: true,
          })
        ).totalDocs,
      ).toBe(1);
      expect(
        (
          await payload.findByID({
            collection: 'users',
            context: { skipRoleGrantProjection: true },
            id: first.id,
            overrideAccess: true,
          })
        ).roles,
      ).toEqual(first.roles);
      expect(
        (
          await payload.findByID({
            collection: 'users',
            id: first.id,
            overrideAccess: true,
          })
        ).roles,
      ).toEqual(['member']);
    } finally {
      await payload.destroy();
      vi.unstubAllEnvs();
      rmSync(directory, { recursive: true, force: true });
    }
  }, 120_000);
});
