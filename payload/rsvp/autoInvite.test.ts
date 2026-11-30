// @vitest-environment node

import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { getPayload } from 'payload';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

const repositoryRoot = fileURLToPath(new URL('../', import.meta.url));
const testTimeout = 30_000;
const numericId = (id: number | string): number =>
  typeof id === 'number' ? id : Number(id);

const state = (async () => {
  const directory = mkdtempSync(join(tmpdir(), 'goldgetters-auto-invite-'));
  vi.stubEnv('DATABASE_URI', `file:${join(directory, 'payload.db')}`);
  vi.stubEnv('PAYLOAD_SECRET', 'test-secret');
  execFileSync('npm', ['run', 'migrate'], {
    cwd: repositoryRoot,
    env: process.env,
    stdio: 'pipe',
  });
  vi.stubEnv('PAYLOAD_MIGRATING', 'true');
  const { default: config } = await import('../../payload.config');
  const payload = await getPayload({ config, key: directory });
  return { payload, directory };
})();

describe('automatic RSVP invitations', () => {
  beforeAll(async () => {
    await state;
  });

  afterAll(async () => {
    const { payload, directory } = await state;
    await payload.destroy();
    rmSync(directory, { force: true, recursive: true });
    vi.unstubAllEnvs();
  });

  it(
    'invites active linked players only, with response none and invitedAt, without opening RSVPs',
    async () => {
      const { payload } = await state;
      const suffix = 'auto-invite-active';
      const users = await Promise.all(
        ['active', 'reserve', 'inactive', 'historical', 'second-active'].map(
          (label) =>
            payload.create({
              collection: 'users',
              data: {
                displayName: label,
                email: `${suffix}-${label}@example.test`,
                password: 'TestPassword123!',
                roles: ['member'],
              },
              overrideAccess: true,
            }),
        ),
      );
      const [
        activeUser,
        reserveUser,
        inactiveUser,
        historicalUser,
        secondActiveUser,
      ] = users;

      const playerSeeds: {
        label: string;
        status: 'active' | 'reserve' | 'inactive' | 'historical';
        user?: number;
      }[] = [
        { label: 'active', status: 'active', user: numericId(activeUser.id) },
        {
          label: 'reserve',
          status: 'reserve',
          user: numericId(reserveUser.id),
        },
        {
          label: 'inactive',
          status: 'inactive',
          user: numericId(inactiveUser.id),
        },
        {
          label: 'historical',
          status: 'historical',
          user: numericId(historicalUser.id),
        },
        {
          label: 'second active',
          status: 'active',
          user: numericId(secondActiveUser.id),
        },
        { label: 'unlinked', status: 'active' },
      ];
      await Promise.all(
        playerSeeds.map(({ status, user }, index) =>
          payload.create({
            collection: 'players',
            data: { name: `${suffix} player ${index}`, status, user },
            overrideAccess: true,
          }),
        ),
      );

      const match = await payload.create({
        collection: 'matches',
        data: { date: '2099-01-01T20:00:00.000Z', title: 'Auto invite match' },
        overrideAccess: true,
      });

      const event = (
        await payload.find({
          collection: 'rsvp-events',
          depth: 0,
          overrideAccess: true,
          where: { match: { equals: match.id } },
        })
      ).docs[0];
      expect(event).toBeTruthy();
      // Opening is still a separate manager action.
      expect(event.invitationSentAt).toBeNull();

      const responses = await payload.find({
        collection: 'rsvp-responses',
        depth: 0,
        overrideAccess: true,
        where: { rsvpEvent: { equals: event.id } },
      });
      expect(responses.docs).toHaveLength(2);
      expect(responses.docs).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ user: activeUser.id }),
          expect.objectContaining({ user: secondActiveUser.id }),
        ]),
      );
      expect(
        responses.docs.every(
          (response) => response.response === 'none' && response.invitedAt,
        ),
      ).toBe(true);
      expect(responses.docs[0].user).not.toBe(reserveUser.id);
      expect(responses.docs[0].user).not.toBe(inactiveUser.id);
      expect(responses.docs[0].user).not.toBe(historicalUser.id);

      // Re-running the hook must not duplicate an existing invitation.
      const { inviteActivePlayers } = await import('./autoInvite');
      await inviteActivePlayers({
        req: { payload, user: undefined } as never,
        rsvpEvent: event,
      });
      const afterRepeat = await payload.find({
        collection: 'rsvp-responses',
        depth: 0,
        overrideAccess: true,
        where: { rsvpEvent: { equals: event.id } },
      });
      expect(afterRepeat.docs).toHaveLength(2);

      const importedMatch = await payload.create({
        collection: 'matches',
        context: { skipRsvpAutoInvite: true },
        data: { date: '2000-01-01T20:00:00.000Z', title: 'Imported match' },
        overrideAccess: true,
      });
      const importedEvent = (
        await payload.find({
          collection: 'rsvp-events',
          depth: 0,
          overrideAccess: true,
          where: { match: { equals: importedMatch.id } },
        })
      ).docs[0];
      const importedResponses = await payload.find({
        collection: 'rsvp-responses',
        depth: 0,
        overrideAccess: true,
        where: { rsvpEvent: { equals: importedEvent.id } },
      });
      expect(importedResponses.docs).toHaveLength(0);
      await payload.delete({
        collection: 'matches',
        id: importedMatch.id,
        overrideAccess: true,
      });

      // Cleanup so later tests see no seeded players.
      await Promise.all(
        responses.docs.map((response) =>
          payload.delete({
            collection: 'rsvp-responses',
            id: response.id,
            overrideAccess: true,
          }),
        ),
      );
      await payload.delete({
        collection: 'matches',
        id: match.id,
        overrideAccess: true,
      });
      await Promise.all(
        (
          await payload.find({
            collection: 'players',
            depth: 0,
            overrideAccess: true,
            where: { name: { like: `${suffix}%` } },
          })
        ).docs.map((player) =>
          payload.delete({
            collection: 'players',
            id: player.id,
            overrideAccess: true,
          }),
        ),
      );
      await Promise.all(
        users.map((user) =>
          payload.delete({
            collection: 'users',
            id: user.id,
            overrideAccess: true,
          }),
        ),
      );
    },
    testTimeout,
  );

  it(
    'rolls back a match when its second invitation fails and creates one complete match on retry',
    async () => {
      const { payload, directory } = await state;
      const { sql } = await import('@payloadcms/db-sqlite');
      const first = await payload.create({
        collection: 'users',
        data: {
          email: 'atomic-first@example.test',
          password: 'TestPassword123!',
          roles: ['member'],
        },
        overrideAccess: true,
      });
      const second = await payload.create({
        collection: 'users',
        data: {
          email: 'atomic-second@example.test',
          password: 'TestPassword123!',
          roles: ['member'],
        },
        overrideAccess: true,
      });
      const firstPlayer = await payload.create({
        collection: 'players',
        data: {
          name: 'Atomic first',
          status: 'active',
          user: numericId(first.id),
        },
        overrideAccess: true,
      });
      const secondPlayer = await payload.create({
        collection: 'players',
        data: {
          name: 'Atomic second',
          status: 'active',
          user: numericId(second.id),
        },
        overrideAccess: true,
      });
      const db = payload.db.drizzle;
      await db.run(
        sql.raw(
          `CREATE TRIGGER fail_second_invite BEFORE INSERT ON rsvp_responses WHEN (SELECT COUNT(*) FROM rsvp_responses WHERE rsvp_event_id = NEW.rsvp_event_id) = 1 BEGIN SELECT RAISE(ABORT, 'synthetic invite failure'); END;`,
        ),
      );
      const data = { date: '2099-03-01T20:00:00.000Z', title: 'Atomic match' };
      await expect(
        payload.create({ collection: 'matches', data, overrideAccess: true }),
      ).rejects.toThrow('insert into "rsvp_responses"');
      const matchesAfterFailure = await payload.find({
        collection: 'matches',
        where: { title: { equals: data.title } },
        overrideAccess: true,
      });
      expect(matchesAfterFailure.totalDocs).toBe(0);
      expect(
        (
          await payload.find({
            collection: 'rsvp-events',
            overrideAccess: true,
          })
        ).totalDocs,
      ).toBe(0);
      expect(
        (
          await payload.find({
            collection: 'rsvp-responses',
            overrideAccess: true,
          })
        ).totalDocs,
      ).toBe(0);
      const fresh = (await import('@libsql/client')).createClient({
        url: `file:${join(directory, 'payload.db')}`,
      });
      expect(
        (
          await fresh.execute(
            "SELECT id FROM matches WHERE title = 'Atomic match'",
          )
        ).rows,
      ).toHaveLength(0);
      expect(
        (await fresh.execute('SELECT id FROM rsvp_events')).rows,
      ).toHaveLength(0);
      expect(
        (await fresh.execute('SELECT id FROM rsvp_responses')).rows,
      ).toHaveLength(0);
      await db.run(sql`DROP TRIGGER fail_second_invite;`);
      const match = await payload.create({
        collection: 'matches',
        data,
        overrideAccess: true,
      });
      const matches = await payload.find({
        collection: 'matches',
        where: { title: { equals: data.title } },
        overrideAccess: true,
      });
      const events = await payload.find({
        collection: 'rsvp-events',
        where: { match: { equals: match.id } },
        overrideAccess: true,
      });
      const responses = await payload.find({
        collection: 'rsvp-responses',
        depth: 0,
        where: { rsvpEvent: { equals: events.docs[0].id } },
        overrideAccess: true,
      });
      expect(matches.totalDocs).toBe(1);
      expect(events.totalDocs).toBe(1);
      expect(responses.totalDocs).toBe(2);
      expect(
        (
          await fresh.execute(
            "SELECT id FROM matches WHERE title = 'Atomic match'",
          )
        ).rows,
      ).toHaveLength(1);
      expect(
        (await fresh.execute('SELECT id FROM rsvp_events')).rows,
      ).toHaveLength(1);
      expect(
        (await fresh.execute('SELECT id FROM rsvp_responses')).rows,
      ).toHaveLength(2);
      fresh.close();
      expect(responses.docs).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ user: first.id, response: 'none' }),
          expect.objectContaining({ user: second.id, response: 'none' }),
        ]),
      );
      await Promise.all(
        responses.docs.map((response) =>
          payload.delete({
            collection: 'rsvp-responses',
            id: response.id,
            overrideAccess: true,
          }),
        ),
      );
      await payload.delete({
        collection: 'matches',
        id: match.id,
        overrideAccess: true,
      });
      await Promise.all(
        [firstPlayer, secondPlayer].map((player) =>
          payload.delete({
            collection: 'players',
            id: player.id,
            overrideAccess: true,
          }),
        ),
      );
      await Promise.all(
        [first, second].map((user) =>
          payload.delete({
            collection: 'users',
            id: user.id,
            overrideAccess: true,
          }),
        ),
      );
    },
    testTimeout,
  );

  it(
    'does not add invitations to an existing legacy event when re-imported',
    async () => {
      const { payload } = await state;
      const match = await payload.create({
        collection: 'matches',
        context: { skipRsvpAutoInvite: true },
        data: {
          date: '2099-02-01T20:00:00.000Z',
          title: 'Legacy preservation match',
        },
        overrideAccess: true,
      });
      const event = (
        await payload.find({
          collection: 'rsvp-events',
          depth: 0,
          overrideAccess: true,
          where: { match: { equals: match.id } },
        })
      ).docs[0];
      const before = (
        await payload.find({
          collection: 'rsvp-responses',
          depth: 0,
          overrideAccess: true,
          where: { rsvpEvent: { equals: event.id } },
        })
      ).docs;

      // A repeat import touches the event without going through match creation.
      await payload.update({
        collection: 'rsvp-events',
        data: { allowMaybe: false },
        id: event.id,
        overrideAccess: true,
      });
      const after = (
        await payload.find({
          collection: 'rsvp-responses',
          depth: 0,
          overrideAccess: true,
          where: { rsvpEvent: { equals: event.id } },
        })
      ).docs;
      expect(after.map((response) => response.id)).toEqual(
        before.map((response) => response.id),
      );

      await payload.delete({
        collection: 'matches',
        id: match.id,
        overrideAccess: true,
      });
    },
    testTimeout,
  );

  it(
    'persists two match creates and an unrelated venue after successful calls',
    async () => {
      const { payload, directory } = await state;
      const user = await payload.create({
        collection: 'users',
        data: {
          email: 'concurrency@example.test',
          password: 'TestPassword123!',
          roles: ['member'],
        },
        overrideAccess: true,
      });
      await payload.create({
        collection: 'players',
        data: {
          name: 'Concurrent player',
          status: 'active',
          user: numericId(user.id),
        },
        overrideAccess: true,
      });
      const results = await Promise.allSettled([
        ...['Concurrent match one', 'Concurrent match two'].map((title) =>
          payload.create({
            collection: 'matches',
            data: { title, date: '2099-06-01T20:00:00.000Z' },
            overrideAccess: true,
          }),
        ),
        payload.create({
          collection: 'venues',
          data: { name: 'Concurrent venue', slug: 'concurrent-venue' },
          overrideAccess: true,
        }),
      ]);
      const { createClient } = await import('@libsql/client');
      const fresh = createClient({
        url: `file:${join(directory, 'payload.db')}`,
      });
      try {
        const matches = await fresh.execute(
          "SELECT id, title FROM matches WHERE title LIKE 'Concurrent match %'",
        );
        const events = await fresh.execute(
          "SELECT id, match_id FROM rsvp_events WHERE match_id IN (SELECT id FROM matches WHERE title LIKE 'Concurrent match %')",
        );
        const invitations = await fresh.execute(
          "SELECT id, rsvp_event_id FROM rsvp_responses WHERE rsvp_event_id IN (SELECT id FROM rsvp_events WHERE match_id IN (SELECT id FROM matches WHERE title LIKE 'Concurrent match %'))",
        );
        const venues = await fresh.execute(
          "SELECT id FROM venues WHERE name = 'Concurrent venue'",
        );
        expect(results.map((result) => result.status)).toEqual([
          'fulfilled',
          'fulfilled',
          'fulfilled',
        ]);
        expect(matches.rows).toHaveLength(2);
        expect(events.rows).toHaveLength(2);
        expect(invitations.rows).toHaveLength(2);
        expect(venues.rows).toHaveLength(1);
        const returnedIds = results.map((result) => {
          if (result.status !== 'fulfilled') {
            throw result.reason;
          }
          return result.value.id;
        });
        expect(matches.rows.map((row) => row.id)).toEqual(
          expect.arrayContaining(returnedIds.slice(0, 2)),
        );
        expect(venues.rows[0].id).toBe(returnedIds[2]);
        await payload.db.upsert({
          collection: 'venues',
          data: { address: 'Updated address' },
          where: { id: { equals: returnedIds[2] } },
        });
        expect(
          (
            await fresh.execute(
              "SELECT address FROM venues WHERE name = 'Concurrent venue'",
            )
          ).rows[0].address,
        ).toBe('Updated address');
        expect(events.rows.map((row) => row.match_id)).toEqual(
          expect.arrayContaining(returnedIds.slice(0, 2)),
        );
        expect(invitations.rows.map((row) => row.rsvp_event_id)).toEqual(
          expect.arrayContaining(events.rows.map((row) => row.id)),
        );
      } finally {
        fresh.close();
      }
    },
    testTimeout,
  );
  it(
    'propagates a real commit failure and permits a later write',
    async () => {
      const { payload, directory } = await state;
      const { sql } = await import('@payloadcms/db-sqlite');
      const db = payload.db.drizzle;
      await db.run(
        sql.raw('CREATE TABLE commit_parent (id INTEGER PRIMARY KEY)'),
      );
      await db.run(
        sql.raw(
          'CREATE TABLE commit_child (parent_id INTEGER REFERENCES commit_parent(id) DEFERRABLE INITIALLY DEFERRED)',
        ),
      );
      await db.run(
        sql.raw(
          "CREATE TRIGGER fail_match_commit AFTER INSERT ON matches WHEN NEW.title = 'Fail commit' BEGIN INSERT INTO commit_child VALUES (42); END",
        ),
      );
      const fresh = (await import('@libsql/client')).createClient({
        url: `file:${join(directory, 'payload.db')}`,
      });
      try {
        const beforeEvents = (await fresh.execute('SELECT id FROM rsvp_events'))
          .rows.length;
        const beforeResponses = (
          await fresh.execute('SELECT id FROM rsvp_responses')
        ).rows.length;
        await expect(
          payload.create({
            collection: 'matches',
            data: { title: 'Fail commit', date: '2099-06-01T20:00:00.000Z' },
            overrideAccess: true,
          }),
        ).rejects.toThrow('FOREIGN KEY constraint failed');
        expect(
          (
            await fresh.execute(
              "SELECT id FROM matches WHERE title = 'Fail commit'",
            )
          ).rows,
        ).toHaveLength(0);
        expect(
          (await fresh.execute('SELECT id FROM rsvp_events')).rows,
        ).toHaveLength(beforeEvents);
        expect(
          (await fresh.execute('SELECT id FROM rsvp_responses')).rows,
        ).toHaveLength(beforeResponses);
        expect(
          (await fresh.execute('SELECT * FROM commit_child')).rows,
        ).toHaveLength(0);
        await payload.create({
          collection: 'venues',
          data: { name: 'After failed commit', slug: 'after-failed-commit' },
          overrideAccess: true,
        });
        expect(
          (
            await fresh.execute(
              "SELECT id FROM venues WHERE name = 'After failed commit'",
            )
          ).rows,
        ).toHaveLength(1);
      } finally {
        fresh.close();
        await db.run(sql.raw('DROP TRIGGER fail_match_commit'));
        await db.run(sql.raw('DROP TABLE commit_child'));
        await db.run(sql.raw('DROP TABLE commit_parent'));
      }
    },
    testTimeout,
  );
});
