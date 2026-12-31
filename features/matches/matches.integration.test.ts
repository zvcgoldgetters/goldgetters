// @vitest-environment node
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { getPayload } from 'payload';
import { describe, expect, it, vi } from 'vitest';

const TEST_TIMEOUT_MS = 120_000;

describe('matches data queries', () => {
  it(
    'returns public match summaries and detail without private fields',
    async () => {
      const directory = mkdtempSync(join(tmpdir(), 'matches-data-'));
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
            email: 'secret-player@example.test',
            password: 'TestPassword123!',
            roles: ['member'],
          },
          overrideAccess: true,
        });

        const homeTeam = await payload.create({
          collection: 'teams',
          data: {
            name: 'ZVC Clubfixture',
            slug: 'zvc-goldgetters',
            contactEmail: 'home-secret@example.test',
            contactPhone: '+32470000001',
          },
          overrideAccess: true,
        });

        const awayTeam = await payload.create({
          collection: 'teams',
          data: {
            name: 'FC Bezoekers',
            slug: 'fc-bezoekers',
            contactEmail: 'away-secret@example.test',
            contactPhone: '+32470000002',
          },
          overrideAccess: true,
        });

        const season = await payload.create({
          collection: 'seasons',
          data: { name: '2026-2027' },
          overrideAccess: true,
        });

        const league = await payload.create({
          collection: 'leagues',
          data: { name: 'Reeks A', slug: 'reeks-a' },
          overrideAccess: true,
        });

        const venue = await payload.create({
          collection: 'venues',
          data: {
            name: 'Sporthal Centrum',
            slug: 'sporthal-centrum',
            address: 'Kerkstraat 1',
            mapUrl: 'javascript:alert(1)',
          },
          overrideAccess: true,
        });

        const scorer = await payload.create({
          collection: 'players',
          data: {
            name: 'Jan Scorer',
            status: 'active',
            shirtNumber: 9,
            user: user.id,
          },
          overrideAccess: true,
        });

        const match = await payload.create({
          collection: 'matches',
          data: {
            title: 'Speeldag 1',
            date: '2026-10-15T20:00:00.000Z',
            status: 'played',
            homeTeam: homeTeam.id,
            awayTeam: awayTeam.id,
            homeScore: 3,
            awayScore: 1,
            season: season.id,
            league: league.id,
            venue: venue.id,
            appearances: [scorer.id],
            events: [
              {
                eventType: 'goal',
                ownGoal: 'none',
                minute: 14,
                player: scorer.id,
                notes: 'PRIVATE EVENT NOTE MUST NOT BE PUBLIC',
              },
            ],
          },
          overrideAccess: true,
        });

        await payload.create({
          collection: 'albums',
          data: {
            title: 'Draft album without photos',
            match: match.id,
            _status: 'draft',
          },
          overrideAccess: true,
        });

        await payload.create({
          collection: 'albums',
          data: {
            title: 'Published empty album',
            match: match.id,
            _status: 'published',
          },
          overrideAccess: true,
        });

        const { findPublicMatches, findPublicMatchById } =
          await import('./data');
        const summaries = await findPublicMatches(payload);
        expect(summaries).toHaveLength(1);
        expect(summaries[0]).toEqual({
          id: match.id,
          title: 'Speeldag 1',
          date: '2026-10-15T20:00:00.000Z',
          status: 'played',
          homeTeamId: String(homeTeam.id),
          homeTeamSlug: 'zvc-goldgetters',
          homeTeamName: 'ZVC Clubfixture',
          awayTeamId: String(awayTeam.id),
          awayTeamSlug: 'fc-bezoekers',
          awayTeamName: 'FC Bezoekers',
          homeTeamImage: null,
          awayTeamImage: null,
          homeScore: 3,
          awayScore: 1,
          seasonId: String(season.id),
          seasonName: '2026-2027',
          leagueName: 'Reeks A',
          leagueLogo: null,
          venueName: 'Sporthal Centrum',
          venueAddress: 'Kerkstraat 1',
          venueMapUrl: null,
          venueImage: null,
        });

        const detail = await findPublicMatchById(String(match.id), payload);
        expect(detail).not.toBeNull();
        expect(detail?.opponentId).toBe(String(awayTeam.id));
        expect(detail?.opponentSlug).toBe('fc-bezoekers');
        expect(detail?.homeTeamSlug).toBe('zvc-goldgetters');
        expect(detail?.awayTeamSlug).toBe('fc-bezoekers');
        expect(detail?.venue).toEqual({
          name: 'Sporthal Centrum',
          address: 'Kerkstraat 1',
          mapUrl: null,
          image: null,
        });
        expect(detail?.appearances).toEqual([
          { id: scorer.id, name: 'Jan Scorer', shirtNumber: 9, image: null },
        ]);
        expect(detail?.events).toHaveLength(1);
        expect(detail?.events[0]?.playerName).toBe('Jan Scorer');
        expect(detail?.events[0]).not.toHaveProperty('notes');
        expect(detail?.albums).toEqual([]);

        const missing = await findPublicMatchById('999999', payload);
        expect(missing).toBeNull();
        expect(await findPublicMatchById('', payload)).toBeNull();
        expect(await findPublicMatchById(-1, payload)).toBeNull();

        const serialized = JSON.stringify({ summaries, detail });
        expect(serialized).not.toContain('secret-player@example.test');
        expect(serialized).not.toContain('home-secret@example.test');
        expect(serialized).not.toContain('away-secret@example.test');
        expect(serialized).not.toContain('+32470000001');
        expect(serialized).not.toContain('javascript:');
        expect(serialized).not.toContain(
          'PRIVATE EVENT NOTE MUST NOT BE PUBLIC',
        );
      } finally {
        await payload.destroy();
        vi.unstubAllEnvs();
        rmSync(directory, { recursive: true, force: true });
      }
    },
    TEST_TIMEOUT_MS,
  );
});
