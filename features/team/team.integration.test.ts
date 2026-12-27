// @vitest-environment node
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { REST_GET } from '@payloadcms/next/routes';
import { getPayload } from 'payload';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { requestOtpLogin, verifyOtpLogin } from '@/payload/auth/otp';

const TEST_TIMEOUT_MS = 120_000;
const directory = mkdtempSync(join(tmpdir(), 'team-roster-'));
// eslint-disable-next-line functional/no-let
let payload: Awaited<ReturnType<typeof getPayload>>;
// eslint-disable-next-line functional/no-let
let getRoute: ReturnType<typeof REST_GET>;

beforeAll(async () => {
  vi.stubEnv('DATABASE_URI', `file:${join(directory, 'payload.db')}`);
  vi.stubEnv('PAYLOAD_SECRET', 'test-secret');
  execFileSync('npm', ['run', 'migrate'], {
    env: process.env,
    stdio: 'pipe',
  });
  vi.stubEnv('PAYLOAD_MIGRATING', 'true');

  const { default: config } = await import('../../payload.config');
  const resolvedConfig = await config;
  payload = await getPayload({ config: resolvedConfig });
  getRoute = REST_GET(resolvedConfig);
}, TEST_TIMEOUT_MS);

afterAll(async () => {
  await payload.destroy();
  vi.unstubAllEnvs();
  rmSync(directory, { recursive: true, force: true });
});

describe('team roster and birthDate field-level access', () => {
  it(
    'returns sorted active and reserve players without private fields and restricts birthDate reads to administrator and director',
    async () => {
      const createUser = (
        email: string,
        roles: (
          'administrator' | 'director' | 'team-manager' | 'treasurer' | 'member'
        )[],
      ) =>
        payload.create({
          collection: 'users',
          data: { email, roles },
          overrideAccess: true,
        });

      const adminUser = await createUser('admin@example.test', [
        'administrator',
      ]);
      const directorUser = await createUser('director@example.test', [
        'director',
      ]);
      const managerUser = await createUser('manager@example.test', [
        'team-manager',
      ]);
      const treasurerUser = await createUser('treasurer@example.test', [
        'treasurer',
      ]);
      const memberUser = await createUser('private-player@example.test', [
        'member',
      ]);

      const team = await payload.create({
        collection: 'teams',
        data: {
          name: 'ZVC Goldgetters A',
          slug: 'zvc-goldgetters-a',
          contactEmail: 'secret-team@example.test',
          contactPhone: '+32470000000',
        },
        overrideAccess: true,
      });

      const linkedPlayer = await payload.create({
        collection: 'players',
        data: {
          name: 'Zander Without Number',
          status: 'active',
          user: memberUser.id,
          birthDate: '1994-05-12',
        },
        overrideAccess: true,
      });

      await payload.create({
        collection: 'players',
        data: {
          name: 'Bram Ten',
          status: 'active',
          shirtNumber: 10,
          birthDate: '1991-11-03',
        },
        overrideAccess: true,
      });

      await payload.create({
        collection: 'players',
        data: {
          name: 'Arne Four',
          status: 'active',
          shirtNumber: 4,
        },
        overrideAccess: true,
      });

      await payload.create({
        collection: 'players',
        data: {
          name: 'Rik Reserve',
          status: 'reserve',
          shirtNumber: 21,
        },
        overrideAccess: true,
      });

      await payload.create({
        collection: 'players',
        data: {
          name: 'Inactive Player',
          status: 'inactive',
          shirtNumber: 99,
        },
        overrideAccess: true,
      });

      await payload.create({
        collection: 'players',
        data: {
          name: 'Historical Player',
          status: 'historical',
          shirtNumber: 88,
        },
        overrideAccess: true,
      });

      const { findPublicTeamRoster } = await import('./data');
      const roster = await findPublicTeamRoster(payload);

      expect(
        roster.corePlayers.every(
          (player) =>
            typeof player.id === 'number' || typeof player.id === 'string',
        ),
      ).toBe(true);
      const emptyProfile = {
        photo: null,
        position: null,
        clubRole: null,
        licenseStatus: null,
        joinedAt: null,
        joinedYear: null,
      };
      expect(
        roster.corePlayers.map(({ id: _id, ...player }) => player),
      ).toEqual([
        {
          name: 'Arne Four',
          initials: 'AF',
          status: 'active',
          shirtNumber: 4,
          teamName: 'Goldgetters',
          ...emptyProfile,
        },
        {
          name: 'Bram Ten',
          initials: 'BT',
          status: 'active',
          shirtNumber: 10,
          teamName: 'Goldgetters',
          ...emptyProfile,
        },
        {
          name: 'Zander Without Number',
          initials: 'ZN',
          status: 'active',
          shirtNumber: null,
          teamName: 'Goldgetters',
          ...emptyProfile,
        },
      ]);

      expect(
        roster.reservePlayers.map(({ id: _id, ...player }) => player),
      ).toEqual([
        {
          name: 'Rik Reserve',
          initials: 'RR',
          status: 'reserve',
          shirtNumber: 21,
          teamName: 'Goldgetters',
          ...emptyProfile,
        },
      ]);

      [...roster.corePlayers, ...roster.reservePlayers].forEach((player) => {
        expect(player).not.toHaveProperty('birthDate');
        expect(player).not.toHaveProperty('age');
        expect(player).not.toHaveProperty('birthdayDayMonth');
        expect(player).not.toHaveProperty('birthdaySortKey');
      });
      expect(roster).not.toHaveProperty('birthdays');
      const serialized = JSON.stringify(roster);
      expect(serialized).not.toContain('private-player@example.test');
      expect(serialized).not.toContain('secret-team@example.test');
      expect(serialized).not.toContain('+32470000000');
      expect(serialized).not.toContain('Inactive Player');
      expect(serialized).not.toContain('Historical Player');
      expect(serialized).not.toContain('1994-05-12');
      expect(serialized).not.toContain('1991-11-03');

      // Local API: administrator & director can read birthDate
      const privilegedResults = await Promise.all(
        [adminUser, directorUser].map((privileged) =>
          payload.find({
            collection: 'players',
            overrideAccess: false,
            user: privileged,
            where: { id: { equals: linkedPlayer.id } },
          }),
        ),
      );
      privilegedResults.forEach((result) => {
        expect(result.docs).toHaveLength(1);
        expect(String(result.docs[0]?.birthDate)).toMatch(/^1994-05-12/);
      });

      // Local API: non-director authenticated roles cannot read birthDate
      const unprivilegedResults = await Promise.all(
        [managerUser, treasurerUser, memberUser].map(async (unprivileged) => {
          const listResult = await payload.find({
            collection: 'players',
            overrideAccess: false,
            user: unprivileged,
            limit: 10,
          });
          const singleResult = await payload.findByID({
            collection: 'players',
            id: linkedPlayer.id,
            overrideAccess: false,
            user: unprivileged,
          });
          return { listResult, singleResult };
        }),
      );
      unprivilegedResults.forEach(({ listResult, singleResult }) => {
        expect(listResult.docs.length).toBeGreaterThanOrEqual(2);
        listResult.docs.forEach((doc) => {
          expect(doc.birthDate).toBeUndefined();
        });
        expect(singleResult.birthDate).toBeUndefined();
      });

      const getSessionToken = async (email: string) => {
        const request = await requestOtpLogin({
          email,
          payload,
          sendEmail: false,
        });
        if (!request.ok || !request.issuedCode) {
          throw new Error('Expected a login code for the test user');
        }
        const login = await verifyOtpLogin({
          email,
          code: request.issuedCode,
          payload,
        });
        if (!login.ok) {
          throw new Error('Expected a session for the test user');
        }
        return login.token;
      };

      // REST API checks using the session returned by passwordless login
      const requestPlayers = async (token?: string) => {
        const headers = new Headers();
        if (token) {
          headers.set('Authorization', `JWT ${token}`);
        }
        return getRoute(
          new Request('http://localhost/api/players?limit=10', { headers }),
          { params: Promise.resolve({ slug: ['players'] }) },
        );
      };

      expect((await requestPlayers()).status).toBe(403);

      const memberToken = await getSessionToken('private-player@example.test');
      const memberResponse = await requestPlayers(memberToken);
      expect(memberResponse.status).toBe(200);
      const memberBody = (await memberResponse.json()) as {
        docs: Record<string, unknown>[];
      };
      expect(memberBody.docs.length).toBeGreaterThanOrEqual(2);
      memberBody.docs.forEach((doc) => {
        expect(doc).not.toHaveProperty('birthDate');
      });

      const directorToken = await getSessionToken('director@example.test');
      const directorResponse = await requestPlayers(directorToken);
      expect(directorResponse.status).toBe(200);
      const directorBody = (await directorResponse.json()) as {
        docs: Record<string, unknown>[];
      };
      expect(
        directorBody.docs.some((doc) => typeof doc.birthDate === 'string'),
      ).toBe(true);
    },
    TEST_TIMEOUT_MS,
  );
});
