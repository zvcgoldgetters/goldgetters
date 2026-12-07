// @vitest-environment node
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { getPayload } from 'payload';
import { describe, expect, it, vi } from 'vitest';

const TEST_TIMEOUT_MS = 120_000;

describe('findPublicTeamRoster', () => {
  it(
    'returns sorted active and reserve players without private fields',
    async () => {
      const directory = mkdtempSync(join(tmpdir(), 'team-roster-'));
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
        const user = await payload.create({
          collection: 'users',
          data: {
            email: 'private-player@example.test',
            password: 'TestPassword123!',
            roles: ['member'],
          },
          overrideAccess: true,
        });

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

        await payload.create({
          collection: 'players',
          data: {
            name: 'Zander Without Number',
            status: 'active',
            team: team.id,
            user: user.id,
          },
          overrideAccess: true,
        });

        await payload.create({
          collection: 'players',
          data: {
            name: 'Bram Ten',
            status: 'active',
            shirtNumber: 10,
            team: team.id,
          },
          overrideAccess: true,
        });

        await payload.create({
          collection: 'players',
          data: {
            name: 'Arne Four',
            status: 'active',
            shirtNumber: 4,
            team: team.id,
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
        expect(
          roster.corePlayers.map(({ id: _id, ...player }) => player),
        ).toEqual([
          {
            name: 'Arne Four',
            status: 'active',
            shirtNumber: 4,
            teamName: 'ZVC Goldgetters A',
          },
          {
            name: 'Bram Ten',
            status: 'active',
            shirtNumber: 10,
            teamName: 'ZVC Goldgetters A',
          },
          {
            name: 'Zander Without Number',
            status: 'active',
            shirtNumber: null,
            teamName: 'ZVC Goldgetters A',
          },
        ]);

        expect(
          roster.reservePlayers.every(
            (player) =>
              typeof player.id === 'number' || typeof player.id === 'string',
          ),
        ).toBe(true);
        expect(
          roster.reservePlayers.map(({ id: _id, ...player }) => player),
        ).toEqual([
          {
            name: 'Rik Reserve',
            status: 'reserve',
            shirtNumber: 21,
            teamName: null,
          },
        ]);

        const serialized = JSON.stringify(roster);
        expect(serialized).not.toContain('private-player@example.test');
        expect(serialized).not.toContain('secret-team@example.test');
        expect(serialized).not.toContain('+32470000000');
        expect(serialized).not.toContain('Inactive Player');
        expect(serialized).not.toContain('Historical Player');
      } finally {
        await payload.destroy();
        vi.unstubAllEnvs();
        rmSync(directory, { recursive: true, force: true });
      }
    },
    TEST_TIMEOUT_MS,
  );
});
