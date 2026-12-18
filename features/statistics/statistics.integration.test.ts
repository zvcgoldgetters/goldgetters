// @vitest-environment node
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { getPayload } from 'payload';
import { describe, expect, it, vi } from 'vitest';

const TEST_TIMEOUT_MS = 120_000;

describe('findPublicStatistics', () => {
  it(
    'aggregates played matches by season and excludes private user fields',
    async () => {
      const directory = mkdtempSync(join(tmpdir(), 'statistics-data-'));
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
            email: 'stats-secret@example.test',
            password: 'TestPassword123!',
            roles: ['member'],
          },
          overrideAccess: true,
        });

        const seasonOne = await payload.create({
          collection: 'seasons',
          data: { name: '2025-2026' },
          overrideAccess: true,
        });

        const seasonTwo = await payload.create({
          collection: 'seasons',
          data: { name: '2026-2027' },
          overrideAccess: true,
        });

        const scorer = await payload.create({
          collection: 'players',
          data: {
            name: 'Jan Scorer',
            status: 'active',
            shirtNumber: 10,
            user: user.id,
          },
          overrideAccess: true,
        });

        const assistant = await payload.create({
          collection: 'players',
          data: {
            name: 'Piet Assist',
            status: 'active',
            shirtNumber: 7,
          },
          overrideAccess: true,
        });

        await payload.create({
          collection: 'matches',
          data: {
            title: 'Speeldag 1',
            date: '2026-01-10T20:00:00.000Z',
            status: 'played',
            season: seasonOne.id,
            appearances: [scorer.id, assistant.id],
            events: [
              {
                eventType: 'goal',
                ownGoal: 'none',
                minute: 10,
                player: scorer.id,
                assistPlayer: assistant.id,
              },
              {
                eventType: 'yellow-card',
                ownGoal: 'none',
                minute: 20,
                player: assistant.id,
              },
            ],
          },
          overrideAccess: true,
        });

        await payload.create({
          collection: 'matches',
          data: {
            title: 'Speeldag 2',
            date: '2026-09-10T20:00:00.000Z',
            status: 'played',
            season: seasonTwo.id,
            appearances: [scorer.id],
            events: [
              {
                eventType: 'goal',
                ownGoal: 'opponent',
                minute: 15,
              },
            ],
          },
          overrideAccess: true,
        });

        await payload.create({
          collection: 'matches',
          data: {
            title: 'Geplande match',
            date: '2026-12-20T20:00:00.000Z',
            status: 'scheduled',
            season: seasonTwo.id,
            appearances: [scorer.id],
            events: [
              {
                eventType: 'goal',
                ownGoal: 'none',
                minute: 5,
                player: scorer.id,
              },
            ],
          },
          overrideAccess: true,
        });

        const { findPublicStatistics } = await import('./data');
        const defaultStats = await findPublicStatistics(undefined, payload);
        expect(defaultStats.selectedSeasonId).toBe(String(seasonTwo.id));
        expect(defaultStats.matchCount).toBe(1);

        const allStats = await findPublicStatistics('all', payload);
        expect(allStats.selectedSeasonId).toBeNull();
        expect(allStats.matchCount).toBe(2);
        expect(allStats.team.totalGoalsFor).toBe(2);
        expect(allStats.team.ownGoalsFor).toBe(1);
        expect(allStats.team.assists).toBe(1);
        expect(allStats.team.yellowCards).toBe(1);
        expect(allStats.players).toEqual([
          {
            playerId: scorer.id,
            playerName: 'Jan Scorer',
            shirtNumber: 10,
            appearances: 2,
            goals: 1,
            assists: 0,
            yellowCards: 0,
            redCards: 0,
            ownGoals: 0,
          },
          {
            playerId: assistant.id,
            playerName: 'Piet Assist',
            shirtNumber: 7,
            appearances: 1,
            goals: 0,
            assists: 1,
            yellowCards: 1,
            redCards: 0,
            ownGoals: 0,
          },
        ]);

        const seasonTwoStats = await findPublicStatistics(
          String(seasonTwo.id),
          payload,
        );
        expect(seasonTwoStats.selectedSeasonId).toBe(String(seasonTwo.id));
        expect(seasonTwoStats.matchCount).toBe(1);
        expect(seasonTwoStats.team.totalGoalsFor).toBe(1);

        const serialized = JSON.stringify(allStats);
        expect(serialized).not.toContain('stats-secret@example.test');
      } finally {
        await payload.destroy();
        vi.unstubAllEnvs();
        rmSync(directory, { recursive: true, force: true });
      }
    },
    TEST_TIMEOUT_MS,
  );
});
