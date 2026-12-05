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
    'keeps a match after event creation fails and recovers invitations without duplicates',
    async () => {
      const { payload } = await state;
      const { sql } = await import('@payloadcms/db-sqlite');
      const { createLocalReq } = await import('payload');
      const { retryMatchInvitations } =
        await import('../collections/matchRsvpEndpoint');
      const user = await payload.create({
        collection: 'users',
        data: {
          email: 'recovery@example.test',
          password: 'TestPassword123!',
          roles: ['member'],
        },
        overrideAccess: true,
      });
      const player = await payload.create({
        collection: 'players',
        data: {
          name: 'Recovery player',
          status: 'active',
          user: numericId(user.id),
        },
        overrideAccess: true,
      });
      await payload.db.drizzle.run(
        sql.raw(
          "CREATE TRIGGER fail_rsvp_event BEFORE INSERT ON rsvp_events BEGIN SELECT RAISE(ABORT, 'event failure'); END;",
        ),
      );
      const match = await payload.create({
        collection: 'matches',
        data: { title: 'Recovery match', date: '2099-01-01T20:00:00.000Z' },
        overrideAccess: true,
      });
      expect(
        (
          await payload.findByID({
            collection: 'matches',
            id: match.id,
            overrideAccess: true,
          })
        ).id,
      ).toBe(match.id);
      expect(
        (
          await payload.find({
            collection: 'rsvp-events',
            where: { match: { equals: match.id } },
            overrideAccess: true,
          })
        ).docs,
      ).toHaveLength(0);
      const req = await createLocalReq(
        {
          user: { ...user, roles: ['team-manager'] },
          req: { routeParams: { id: String(match.id) } },
        },
        payload,
      );
      await expect(retryMatchInvitations.handler(req)).rejects.toThrow();
      await payload.db.drizzle.run(sql.raw('DROP TRIGGER fail_rsvp_event'));
      await payload.db.drizzle.run(
        sql.raw(
          "CREATE TRIGGER fail_rsvp_response BEFORE INSERT ON rsvp_responses BEGIN SELECT RAISE(ABORT, 'invitation failure'); END;",
        ),
      );
      await expect(retryMatchInvitations.handler(req)).rejects.toThrow();
      const pendingEvent = (
        await payload.find({
          collection: 'rsvp-events',
          where: { match: { equals: match.id } },
          overrideAccess: true,
        })
      ).docs[0];
      const { openRsvps } = await import('../collections/rsvpEndpoints');
      const eventReq = await createLocalReq(
        {
          user: { ...user, roles: ['team-manager'] },
          req: { routeParams: { id: String(pendingEvent.id) } },
        },
        payload,
      );
      expect((await openRsvps.handler(eventReq)).status).toBe(409);
      await payload.db.drizzle.run(sql.raw('DROP TRIGGER fail_rsvp_response'));
      const retryReq = () =>
        createLocalReq(
          {
            user: { ...user, roles: ['team-manager'] },
            req: { routeParams: { id: String(match.id) } },
          },
          payload,
        );
      const results = await Promise.all([
        retryMatchInvitations.handler(await retryReq()),
        retryMatchInvitations.handler(await retryReq()),
      ]);
      expect(results.map((result) => result.status)).toEqual([200, 200]);
      expect((await openRsvps.handler(eventReq)).status).toBe(200);
      const events = await payload.find({
        collection: 'rsvp-events',
        where: { match: { equals: match.id } },
        overrideAccess: true,
      });
      expect(events.docs).toHaveLength(1);
      const responses = await payload.find({
        collection: 'rsvp-responses',
        depth: 0,
        where: { rsvpEvent: { equals: events.docs[0].id } },
        overrideAccess: true,
      });
      expect(responses.docs).toHaveLength(1);
      expect(responses.docs[0].user).toBe(user.id);
      await payload.delete({
        collection: 'rsvp-responses',
        id: responses.docs[0].id,
        overrideAccess: true,
      });
      await payload.delete({
        collection: 'matches',
        id: match.id,
        overrideAccess: true,
      });
      await payload.delete({
        collection: 'players',
        id: player.id,
        overrideAccess: true,
      });
      await payload.delete({
        collection: 'users',
        id: user.id,
        overrideAccess: true,
      });
    },
    testTimeout,
  );

  it(
    'recovers a missing RSVP event across overlapping retries',
    async () => {
      const { payload } = await state;
      const { sql } = await import('@payloadcms/db-sqlite');
      const { createLocalReq } = await import('payload');
      const { retryMatchInvitations } =
        await import('../collections/matchRsvpEndpoint');
      await payload.db.drizzle.run(
        sql.raw(
          "CREATE TRIGGER fail_event_race BEFORE INSERT ON rsvp_events BEGIN SELECT RAISE(ABORT, 'event failure'); END;",
        ),
      );
      const match = await payload.create({
        collection: 'matches',
        data: { title: 'Recovery race', date: '2099-01-01T20:00:00.000Z' },
        overrideAccess: true,
      });
      await payload.db.drizzle.run(sql.raw('DROP TRIGGER fail_event_race'));
      const { primeRequestRoles } = await import('../access/requestRoles');
      const req = async () => {
        const localReq = await createLocalReq(
          {
            user: {
              id: 1,
              email: 'manager@example.test',
              createdAt: '2026-01-01T00:00:00.000Z',
              updatedAt: '2026-01-01T00:00:00.000Z',
              roles: ['team-manager'],
              collection: 'users',
            },
            req: { routeParams: { id: String(match.id) } },
          },
          payload,
        );
        primeRequestRoles(localReq, ['team-manager']);
        return localReq;
      };
      const requests = await Promise.all([req(), req()]);
      const responses = await Promise.all(
        requests.map((request) =>
          Promise.resolve(retryMatchInvitations.handler(request)),
        ),
      );
      expect(responses.map((response) => response.status)).toEqual([200, 200]);
      const events = await payload.find({
        collection: 'rsvp-events',
        where: { match: { equals: match.id } },
        overrideAccess: true,
      });
      expect(events.docs).toHaveLength(1);
      await payload.delete({
        collection: 'matches',
        id: match.id,
        overrideAccess: true,
      });
    },
    testTimeout,
  );

  it(
    'resets readiness when an empty RSVP event is deleted so retrying recreates it',
    async () => {
      const { payload } = await state;
      const { createLocalReq } = await import('payload');
      const { primeRequestRoles } = await import('../access/requestRoles');
      const { retryMatchInvitations } =
        await import('../collections/matchRsvpEndpoint');
      const match = await payload.create({
        collection: 'matches',
        data: {
          title: 'Deleted empty event',
          date: '2099-01-02T20:00:00.000Z',
        },
        overrideAccess: true,
      });
      const makeReq = async () => {
        const localReq = await createLocalReq(
          {
            user: {
              id: 1,
              email: 'manager@example.test',
              createdAt: '2026-01-01T00:00:00.000Z',
              updatedAt: '2026-01-01T00:00:00.000Z',
              roles: ['team-manager'],
              collection: 'users',
            },
            req: { routeParams: { id: String(match.id) } },
          },
          payload,
        );
        primeRequestRoles(localReq, ['team-manager']);
        return localReq;
      };
      const firstResponse = await retryMatchInvitations.handler(
        await makeReq(),
      );
      expect(firstResponse.status).toBe(200);
      expect(await firstResponse.json()).toEqual({ ready: true });

      const initialEvents = await payload.find({
        collection: 'rsvp-events',
        where: { match: { equals: match.id } },
        overrideAccess: true,
      });
      expect(initialEvents.docs).toHaveLength(1);

      await payload.delete({
        collection: 'rsvp-events',
        id: initialEvents.docs[0].id,
        overrideAccess: true,
      });
      const matchAfterDelete = await payload.findByID({
        collection: 'matches',
        id: match.id,
        overrideAccess: true,
      });
      expect(matchAfterDelete.rsvpSetupPending).toBe(true);

      const retryResponse = await retryMatchInvitations.handler(
        await makeReq(),
      );
      expect(retryResponse.status).toBe(200);
      expect(await retryResponse.json()).toEqual({ ready: true });

      const recreatedEvents = await payload.find({
        collection: 'rsvp-events',
        where: { match: { equals: match.id } },
        overrideAccess: true,
      });
      expect(recreatedEvents.docs).toHaveLength(1);

      await payload.delete({
        collection: 'matches',
        id: match.id,
        overrideAccess: true,
      });
    },
    testTimeout,
  );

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

      const beforeSetup = await payload.find({
        collection: 'rsvp-events',
        where: { match: { equals: match.id } },
        overrideAccess: true,
      });
      expect(beforeSetup.totalDocs).toBe(0);
      expect(match.rsvpSetupPending).toBe(true);
      const { recoverMatchInvitations } = await import('./autoInvite');
      await recoverMatchInvitations({
        req: { payload } as never,
        matchId: match.id,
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
      const { createLocalReq } = await import('payload');
      const { retryMatchInvitations } =
        await import('../collections/matchRsvpEndpoint');
      const importReq = await createLocalReq(
        {
          user: { ...activeUser, roles: ['team-manager'] },
          req: { routeParams: { id: String(importedMatch.id) } },
        },
        payload,
      );
      expect((await retryMatchInvitations.handler(importReq)).status).toBe(200);
      expect(
        (
          await payload.find({
            collection: 'rsvp-responses',
            where: { rsvpEvent: { equals: importedEvent.id } },
            overrideAccess: true,
          })
        ).docs,
      ).toHaveLength(0);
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
    'keeps partial invitations and completes them on retry',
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
      const match = await payload.create({
        collection: 'matches',
        data,
        overrideAccess: true,
      });
      const { recoverMatchInvitations } = await import('./autoInvite');
      await expect(
        recoverMatchInvitations({
          req: { payload } as never,
          matchId: match.id,
        }),
      ).rejects.toThrow();
      const incomplete = await payload.findByID({
        collection: 'matches',
        id: match.id,
        overrideAccess: true,
      });
      expect(incomplete.rsvpSetupPending).toBe(true);
      const partialEvents = await payload.find({
        collection: 'rsvp-events',
        where: { match: { equals: match.id } },
        overrideAccess: true,
      });
      const partialResponses = await payload.find({
        collection: 'rsvp-responses',
        where: { rsvpEvent: { equals: partialEvents.docs[0].id } },
        overrideAccess: true,
      });
      expect(partialEvents.totalDocs).toBe(1);
      expect(partialResponses.totalDocs).toBe(1);
      const fresh = (await import('@libsql/client')).createClient({
        url: `file:${join(directory, 'payload.db')}`,
      });
      await db.run(sql`DROP TRIGGER fail_second_invite;`);
      await recoverMatchInvitations({
        req: { payload, user: undefined } as never,
        matchId: match.id,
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
        expect(events.rows).toHaveLength(0);
        expect(invitations.rows).toHaveLength(0);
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
      } finally {
        fresh.close();
      }
    },
    testTimeout,
  );
  it(
    'propagates an invalid write and permits a later write',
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
        ).rejects.toThrow();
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
