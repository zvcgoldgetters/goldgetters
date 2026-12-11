// @vitest-environment node

import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { getPayload } from 'payload';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { userRoles, type UserRole } from '../access/roles';

const repositoryRoot = fileURLToPath(new URL('../../', import.meta.url));
const directory = mkdtempSync(join(tmpdir(), 'goldgetters-launch-access-'));
const testPrefix = randomUUID();
const testTimestamp = '2026-01-01T00:00:00.000Z';
const integrationTestTimeout = 30_000;
const integrationSetupTimeout = 120_000;

type TestUser = {
  collection: 'users';
  createdAt: string;
  email: string;
  id: number;
  roles: UserRole[];
  updatedAt: string;
};

// Assigned by the asynchronous integration setup.
// eslint-disable-next-line functional/no-let
let payload: Awaited<ReturnType<typeof getPayload>>;
// eslint-disable-next-line functional/no-let
let actors: Record<UserRole, TestUser>;

describe('M7 launch access acceptance', () => {
  beforeAll(async () => {
    vi.stubEnv('DATABASE_URI', `file:${join(directory, 'payload.db')}`);
    vi.stubEnv('PAYLOAD_SECRET', 'test-secret');
    execFileSync('npm', ['run', 'migrate'], {
      cwd: repositoryRoot,
      env: process.env,
      stdio: 'pipe',
    });
    vi.stubEnv('PAYLOAD_MIGRATING', 'true');
    const { default: config } = await import('../../payload.config');
    payload = await getPayload({ config: await config });

    actors = await userRoles.reduce<Promise<Record<UserRole, TestUser>>>(
      async (previous, role) => {
        const users = await previous;
        const user = await payload.create({
          collection: 'users',
          data: {
            email: `${testPrefix}-${role}@example.test`,
            password: 'TestPassword123!',
            roles: [role],
          },
          overrideAccess: true,
        });

        return {
          ...users,
          [role]: {
            ...(user as unknown as Omit<TestUser, 'collection'>),
            collection: 'users',
          },
        };
      },
      Promise.resolve({} as Record<UserRole, TestUser>),
    );
  }, integrationSetupTimeout);

  afterAll(async () => {
    await payload.destroy();
    vi.unstubAllEnvs();
    rmSync(directory, { recursive: true, force: true });
  });

  it(
    'lets organizers manage team events while members can only read them',
    async () => {
      const { member, 'team-manager': teamManager } = actors;
      const event = await payload.create({
        collection: 'team-events',
        data: {
          date: testTimestamp,
          title: 'Launch permission rehearsal',
          type: 'training',
        },
        overrideAccess: false,
        user: teamManager,
      });

      const updatedEvent = await payload.update({
        collection: 'team-events',
        data: { title: 'Updated permission rehearsal' },
        id: event.id,
        overrideAccess: false,
        user: teamManager,
      });
      expect(updatedEvent.title).toBe('Updated permission rehearsal');

      await expect(
        payload.create({
          collection: 'team-events',
          data: {
            date: testTimestamp,
            title: 'Member must not create',
            type: 'training',
          },
          overrideAccess: false,
          user: member,
        }),
      ).rejects.toThrow();
      await expect(
        payload.update({
          collection: 'team-events',
          data: { title: 'Member must not edit' },
          id: event.id,
          overrideAccess: false,
          user: member,
        }),
      ).rejects.toThrow();
      await expect(
        payload.delete({
          collection: 'team-events',
          id: event.id,
          overrideAccess: false,
          user: member,
        }),
      ).rejects.toThrow();

      await expect(
        payload.findByID({
          collection: 'team-events',
          id: event.id,
          overrideAccess: false,
          user: member,
        }),
      ).resolves.toMatchObject({ title: 'Updated permission rehearsal' });

      await payload.delete({
        collection: 'team-events',
        id: event.id,
        overrideAccess: false,
        user: teamManager,
      });
    },
    integrationTestTimeout,
  );

  it(
    'keeps private finance treasurer-managed and tests update plus denied mutations',
    async () => {
      const { administrator, director, editor, member, treasurer } = actors;
      const booking = await payload.create({
        collection: 'bookings',
        data: {
          amount: 125,
          category: 'Synthetic dues',
          date: testTimestamp,
          note: 'Private synthetic finance note',
          status: 'planned',
        },
        overrideAccess: false,
        user: treasurer,
      });

      const updatedBooking = await payload.update({
        collection: 'bookings',
        data: { amount: 150, status: 'paid' },
        id: booking.id,
        overrideAccess: false,
        user: treasurer,
      });
      expect(updatedBooking).toMatchObject({ amount: 150, status: 'paid' });

      await [director, editor, member, actors['team-manager']].reduce(
        async (previous, deniedUser) => {
          await previous;
          await expect(
            payload.findByID({
              collection: 'bookings',
              id: booking.id,
              overrideAccess: false,
              user: deniedUser,
            }),
            deniedUser.roles.join(','),
          ).rejects.toThrow();
          await expect(
            payload.update({
              collection: 'bookings',
              data: { note: 'Must remain private' },
              id: booking.id,
              overrideAccess: false,
              user: deniedUser,
            }),
          ).rejects.toThrow();
          await expect(
            payload.delete({
              collection: 'bookings',
              id: booking.id,
              overrideAccess: false,
              user: deniedUser,
            }),
          ).rejects.toThrow();
        },
        Promise.resolve(),
      );

      await expect(
        payload.findByID({
          collection: 'bookings',
          id: booking.id,
          overrideAccess: false,
          user: administrator,
        }),
      ).resolves.toMatchObject({
        amount: 150,
        note: 'Private synthetic finance note',
      });

      await payload.delete({
        collection: 'bookings',
        id: booking.id,
        overrideAccess: false,
        user: treasurer,
      });
    },
    integrationTestTimeout,
  );

  it(
    'keeps player account links private from organizers while directors can read them',
    async () => {
      const { director, member, 'team-manager': teamManager } = actors;
      const player = await payload.create({
        collection: 'players',
        data: {
          name: 'Synthetic linked player',
          status: 'active',
          user: member.id,
        },
        overrideAccess: true,
      });

      const managerView = await payload.findByID({
        collection: 'players',
        depth: 0,
        id: player.id,
        overrideAccess: false,
        user: teamManager,
      });
      expect(managerView.name).toBe('Synthetic linked player');
      expect(managerView.user).toBeUndefined();

      const directorView = await payload.findByID({
        collection: 'players',
        depth: 0,
        id: player.id,
        overrideAccess: false,
        user: director,
      });
      expect(directorView.user).toBe(member.id);

      await payload.delete({
        collection: 'players',
        id: player.id,
        overrideAccess: true,
      });
    },
    integrationTestTimeout,
  );
});
