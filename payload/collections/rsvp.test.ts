import type { CollectionConfig, Field, PayloadRequest } from 'payload';
import { describe, expect, it, vi } from 'vitest';
import { denyAllField } from '../access/roles';
import {
  allowRsvpEventsRead,
  allowRsvpEventsUpdate,
  allowRsvpResponsesCreate,
  allowRsvpResponsesDelete,
  allowRsvpResponsesRead,
  allowRsvpResponsesUpdate,
  getUserRsvpScope,
  isRsvpEventManager,
  isRsvpInviteeOrManagerField,
  isRsvpManagerForResponseField,
} from '../access/rsvp';
import { RsvpEvents } from './RsvpEvents';
import { RsvpResponses } from './RsvpResponses';

function findField(
  collection: CollectionConfig,
  name: string,
): Field | undefined {
  return collection.fields.find(
    (field) => 'name' in field && field.name === name,
  );
}

type MockRsvpEventDoc = {
  guestListVisibility?: string;
  id: number | string;
  invitationSentAt?: string | null;
  organizers?: unknown[];
};

function mockRequest(
  user: unknown,
  findResults: {
    invitedEvents?: MockRsvpEventDoc[];
    managedEvents?: MockRsvpEventDoc[];
    responses?: unknown[];
  } = {},
): {
  find: ReturnType<typeof vi.fn>;
  req: PayloadRequest;
} {
  const find = vi.fn(
    ({
      collection,
      where,
    }: {
      collection: string;
      where?: Record<string, unknown>;
    }) => {
      if (collection === 'rsvp-events') {
        if (where && 'and' in where) {
          return Promise.resolve({
            docs: (findResults.invitedEvents ?? []).filter(
              (eventDoc) =>
                eventDoc.invitationSentAt !== null &&
                eventDoc.invitationSentAt !== undefined,
            ),
          });
        }

        return Promise.resolve({ docs: findResults.managedEvents ?? [] });
      }

      return Promise.resolve({ docs: findResults.responses ?? [] });
    },
  );

  return {
    find,
    req: {
      context: {},
      payload: { find },
      user,
    } as unknown as PayloadRequest,
  };
}

const organizerUserId = 10;
const invitedMemberId = 12;
const peerUserId = 21;
const directorUserId = 14;
const managedEventId = 100;
const visibleInvitedEventId = 101;
const hiddenInvitedEventId = 102;
const draftInvitedEventId = 103;
const expectedScopeFindCalls = 3;

describe('team event and RSVP collection schemas', () => {
  it('restricts rsvp-events teamEvent updates to administrator and team-manager', () => {
    const teamEventField = findField(RsvpEvents, 'match');
    const teamEventUpdateAccess =
      teamEventField && 'access' in teamEventField
        ? teamEventField.access?.update
        : undefined;

    expect(typeof teamEventUpdateAccess).toBe('function');
    expect(
      teamEventUpdateAccess?.(
        mockRequest({ id: organizerUserId, roles: ['administrator'] }),
      ),
    ).toBe(true);
    expect(
      teamEventUpdateAccess?.(
        mockRequest({ id: organizerUserId, roles: ['team-manager'] }),
      ),
    ).toBe(true);
    expect(
      teamEventUpdateAccess?.(
        mockRequest({ id: organizerUserId, roles: ['member'] }),
      ),
    ).toBe(false);
  });

  it('keeps the simplified RSVP event schema without redundant lifecycle fields', () => {
    expect(RsvpEvents.slug).toBe('rsvp-events');
    expect(
      RsvpEvents.fields
        .filter((field) => 'name' in field)
        .map((field) => field.name),
    ).toEqual([
      'displayTitle',
      'match',
      'organizers',
      'allowMaybe',
      'guestListVisibility',
      'invitationStatus',
      'invitationSentAt',
    ]);
    expect(findField(RsvpEvents, 'invitationStatus')).toMatchObject({
      type: 'select',
      required: true,
      defaultValue: 'draft',
      options: [
        { label: 'Draft', value: 'draft' },
        { label: 'Sent', value: 'sent' },
      ],
    });
    expect(findField(RsvpEvents, 'invitationSentAt')).toMatchObject({
      type: 'date',
      admin: { readOnly: true },
      access: {
        create: denyAllField,
        update: denyAllField,
      },
    });
  });

  it('defines simplified user-scoped RSVP responses and field access boundaries', () => {
    expect(RsvpResponses.slug).toBe('rsvp-responses');
    expect(RsvpResponses.indexes).toEqual([
      { fields: ['rsvpEvent', 'user'], unique: true },
    ]);
    expect(
      RsvpResponses.fields
        .filter((field) => 'name' in field)
        .map((field) => field.name),
    ).toEqual([
      'rsvpEvent',
      'user',
      'response',
      'comment',
      'invitedAt',
      'receivedAt',
      'respondedAt',
      'tokenHash',
      'tokenExpiresAt',
      'tokenRevokedAt',
      'tokenLastUsedAt',
    ]);

    expect(findField(RsvpResponses, 'rsvpEvent')).toMatchObject({
      required: true,
      access: {
        create: isRsvpManagerForResponseField,
        update: denyAllField,
      },
    });
    expect(findField(RsvpResponses, 'user')).toMatchObject({
      relationTo: 'users',
      required: true,
      access: {
        create: isRsvpManagerForResponseField,
        update: isRsvpManagerForResponseField,
      },
    });
    expect(findField(RsvpResponses, 'tokenHash')).toMatchObject({
      unique: true,
      index: true,
      admin: { hidden: true },
      access: {
        read: denyAllField,
        create: denyAllField,
        update: denyAllField,
      },
    });
    ['invitedAt', 'receivedAt'].forEach((fieldName) => {
      expect(findField(RsvpResponses, fieldName)).toMatchObject({
        type: 'date',
        admin: { readOnly: true },
        access: {
          read: isRsvpInviteeOrManagerField,
          create: denyAllField,
          update: denyAllField,
        },
      });
    });
    expect(findField(RsvpResponses, 'respondedAt')).toMatchObject({
      type: 'date',
      admin: { readOnly: true },
      access: {
        create: denyAllField,
        update: denyAllField,
      },
    });
    ['tokenExpiresAt', 'tokenRevokedAt', 'tokenLastUsedAt'].forEach(
      (fieldName) => {
        expect(findField(RsvpResponses, fieldName)).toMatchObject({
          type: 'date',
          admin: { readOnly: true },
          access: {
            read: isRsvpManagerForResponseField,
            create: denyAllField,
            update: denyAllField,
          },
        });
      },
    );
    expect(findField(RsvpResponses, 'comment')).toMatchObject({
      access: {
        read: isRsvpInviteeOrManagerField,
      },
    });
  });
});

describe('RSVP access helpers', () => {
  it('caches per-request RSVP scope and enforces organizer and invitee boundaries', async () => {
    const organizerReq = mockRequest(
      { id: organizerUserId, roles: ['member'] },
      {
        invitedEvents: [
          {
            guestListVisibility: 'invitees',
            id: visibleInvitedEventId,
            invitationSentAt: '2026-01-01T00:00:00.000Z',
          },
        ],
        managedEvents: [
          {
            id: managedEventId,
            organizers: [organizerUserId],
          },
        ],
        responses: [{ rsvpEvent: visibleInvitedEventId }],
      },
    );

    const firstScope = await getUserRsvpScope(organizerReq.req);
    const secondScope = await getUserRsvpScope(organizerReq.req);
    expect(firstScope).toBe(secondScope);
    expect(organizerReq.find).toHaveBeenCalledTimes(expectedScopeFindCalls);
    const eventQueries = organizerReq.find.mock.calls
      .map(([args]) => args as { collection?: string; where?: unknown })
      .filter((args) => args.collection === 'rsvp-events');
    const sentAtQueries = eventQueries.filter(({ where }) =>
      JSON.stringify(where).includes('"invitationSentAt":{"exists":true}'),
    );
    expect(sentAtQueries).toHaveLength(1);
    expect([...firstScope.managedEventIds]).toEqual([managedEventId]);
    expect([...firstScope.invitedEventIds]).toEqual([visibleInvitedEventId]);

    expect(await allowRsvpEventsUpdate({ req: organizerReq.req })).toEqual({
      id: { in: [managedEventId] },
    });
    expect(
      await allowRsvpResponsesCreate({
        data: { rsvpEvent: managedEventId },
        req: organizerReq.req,
      }),
    ).toBe(true);
    expect(
      await allowRsvpResponsesCreate({
        data: { rsvpEvent: visibleInvitedEventId },
        req: organizerReq.req,
      }),
    ).toBe(false);
    expect(await allowRsvpResponsesDelete({ req: organizerReq.req })).toEqual({
      rsvpEvent: { in: [managedEventId] },
    });

    expect(
      isRsvpEventManager(
        { id: organizerUserId, roles: ['member'] },
        { organizers: [organizerUserId] },
      ),
    ).toBe(true);
    expect(
      isRsvpEventManager(
        { id: invitedMemberId, roles: ['member'] },
        { organizers: [organizerUserId] },
      ),
    ).toBe(false);
  });

  it('gates invitee reads and writes on invitationSentAt being set', async () => {
    const lifecycleReq = mockRequest(
      { id: invitedMemberId, roles: ['member'] },
      {
        invitedEvents: [
          {
            guestListVisibility: 'invitees',
            id: draftInvitedEventId,
            invitationSentAt: null,
          },
          {
            guestListVisibility: 'invitees',
            id: visibleInvitedEventId,
            invitationSentAt: '2026-01-01T00:00:00.000Z',
          },
          {
            guestListVisibility: 'organizers',
            id: hiddenInvitedEventId,
            invitationSentAt: '2026-01-01T00:00:00.000Z',
          },
        ],
        responses: [
          { rsvpEvent: draftInvitedEventId },
          { rsvpEvent: visibleInvitedEventId },
          { rsvpEvent: hiddenInvitedEventId },
        ],
      },
    );

    expect(await allowRsvpEventsRead({ req: lifecycleReq.req })).toEqual({
      id: { in: [visibleInvitedEventId, hiddenInvitedEventId] },
    });
    expect(await allowRsvpResponsesRead({ req: lifecycleReq.req })).toEqual({
      or: [
        {
          and: [
            { user: { equals: invitedMemberId } },
            {
              rsvpEvent: {
                in: [visibleInvitedEventId, hiddenInvitedEventId],
              },
            },
          ],
        },
        { rsvpEvent: { in: [visibleInvitedEventId] } },
      ],
    });
    expect(await allowRsvpResponsesUpdate({ req: lifecycleReq.req })).toEqual({
      and: [
        { user: { equals: invitedMemberId } },
        {
          rsvpEvent: {
            in: [visibleInvitedEventId, hiddenInvitedEventId],
          },
        },
      ],
    });
  });

  it('blocks query-filter probing and cross-event field mutation on RSVP responses', async () => {
    const inviteeReq = mockRequest(
      { id: invitedMemberId, roles: ['member'] },
      {
        invitedEvents: [
          {
            guestListVisibility: 'invitees',
            id: visibleInvitedEventId,
            invitationSentAt: '2026-01-01T00:00:00.000Z',
          },
          {
            guestListVisibility: 'organizers',
            id: hiddenInvitedEventId,
            invitationSentAt: '2026-01-01T00:00:00.000Z',
          },
        ],
        responses: [
          { rsvpEvent: visibleInvitedEventId },
          { rsvpEvent: hiddenInvitedEventId },
        ],
      },
    );

    expect(
      await isRsvpInviteeOrManagerField({
        req: inviteeReq.req,
      }),
    ).toBe(false);
    expect(
      await isRsvpManagerForResponseField({
        req: inviteeReq.req,
      }),
    ).toBe(false);
    expect(
      await isRsvpManagerForResponseField({
        data: { rsvpEvent: hiddenInvitedEventId },
        doc: { rsvpEvent: managedEventId },
        req: mockRequest(
          { id: organizerUserId, roles: ['member'] },
          {
            managedEvents: [
              { id: managedEventId, organizers: [organizerUserId] },
            ],
          },
        ).req,
      }),
    ).toBe(false);

    expect(
      await isRsvpInviteeOrManagerField({
        doc: { user: invitedMemberId, rsvpEvent: hiddenInvitedEventId },
        req: inviteeReq.req,
      }),
    ).toBe(true);
    expect(
      await isRsvpInviteeOrManagerField({
        doc: { user: peerUserId, rsvpEvent: visibleInvitedEventId },
        req: inviteeReq.req,
      }),
    ).toBe(false);

    const uninvolvedDirectorReq = mockRequest({
      id: directorUserId,
      roles: ['director'],
    });
    expect(await allowRsvpEventsRead({ req: uninvolvedDirectorReq.req })).toBe(
      false,
    );
    expect(
      await allowRsvpResponsesRead({ req: uninvolvedDirectorReq.req }),
    ).toBe(false);
    expect(
      await allowRsvpResponsesUpdate({ req: uninvolvedDirectorReq.req }),
    ).toBe(false);
  });
});
