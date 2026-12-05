import type { CollectionConfig, Field, PayloadRequest } from 'payload';
import { describe, expect, it, vi } from 'vitest';
import { primeRequestRoles } from '../access/requestRoles';
import { denyAllField, type UserRole } from '../access/roles';
import {
  allowRsvpEventsRead,
  allowRsvpEventsUpdate,
  allowRsvpResponsesCreate,
  allowRsvpResponsesDelete,
  allowRsvpResponsesRead,
  allowRsvpResponsesUpdate,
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

  const req = {
    context: {},
    payload: { find },
    user,
  } as unknown as PayloadRequest;

  const roles =
    user && typeof user === 'object' && 'roles' in user
      ? (user as { roles?: unknown }).roles
      : undefined;
  if (Array.isArray(roles)) {
    primeRequestRoles(req, roles as UserRole[]);
  }

  return {
    find,
    req,
  };
}

const organizerUserId = 10;

describe('team event and RSVP collection schemas', () => {
  it('restricts rsvp-events teamEvent updates to administrator and team-manager', async () => {
    const teamEventField = findField(RsvpEvents, 'match');
    const teamEventUpdateAccess =
      teamEventField && 'access' in teamEventField
        ? teamEventField.access?.update
        : undefined;

    expect(typeof teamEventUpdateAccess).toBe('function');
    expect(
      await teamEventUpdateAccess?.(
        mockRequest({ id: organizerUserId, roles: ['administrator'] }),
      ),
    ).toBe(true);
    expect(
      await teamEventUpdateAccess?.(
        mockRequest({ id: organizerUserId, roles: ['team-manager'] }),
      ),
    ).toBe(true);
    expect(
      await teamEventUpdateAccess?.(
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
    ).toEqual(['displayTitle', 'match', 'allowMaybe', 'invitationSentAt']);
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
  it('only grants management to administrators and team managers', async () => {
    await Promise.all(
      ['administrator', 'team-manager'].map(async (role) => {
        const managerReq = mockRequest({ id: 1, roles: [role] }).req;
        expect(isRsvpEventManager(managerReq.user)).toBe(true);
        expect(await allowRsvpEventsUpdate({ req: managerReq } as never)).toBe(
          true,
        );
        expect(
          await allowRsvpResponsesCreate({ req: managerReq } as never),
        ).toBe(true);
        expect(
          await allowRsvpResponsesDelete({ req: managerReq } as never),
        ).toBe(true);
      }),
    );
    const req = mockRequest({ id: 2, roles: ['member'] }).req;
    expect(isRsvpEventManager(req.user)).toBe(false);
    expect(await allowRsvpEventsUpdate({ req } as never)).toBe(false);
    expect(await allowRsvpResponsesCreate({ req } as never)).toBe(false);
    expect(await allowRsvpResponsesDelete({ req } as never)).toBe(false);
  });

  it('limits responses to the invitee and opened events', async () => {
    const { req } = mockRequest(
      { id: 12, roles: ['member'] },
      {
        responses: [{ rsvpEvent: 101 }, { rsvpEvent: 103 }],
        invitedEvents: [
          { id: 101, invitationSentAt: '2026-01-01T00:00:00.000Z' },
          { id: 103, invitationSentAt: null },
        ],
      },
    );
    expect(await allowRsvpEventsRead({ req } as never)).toEqual({
      id: { in: [101] },
    });
    const own = {
      and: [{ user: { equals: 12 } }, { rsvpEvent: { in: [101] } }],
    };
    expect(await allowRsvpResponsesRead({ req } as never)).toEqual(own);
    expect(await allowRsvpResponsesUpdate({ req } as never)).toEqual(own);
    expect(
      await isRsvpInviteeOrManagerField({ req, doc: { user: 21 } } as never),
    ).toBe(false);
    expect(
      await isRsvpInviteeOrManagerField({ req, doc: { user: 12 } } as never),
    ).toBe(true);
  });

  it('does not treat an incomplete legacy sent date as opened', async () => {
    const { req } = mockRequest(
      { id: 12, roles: ['member'] },
      {
        responses: [{ rsvpEvent: 101 }, { rsvpEvent: 102 }],
        invitedEvents: [
          { id: 101, invitationSentAt: '2026-01-01T00:00:00.000Z' },
          { id: 102, invitationSentAt: '12:34' },
        ],
      },
    );
    expect(await allowRsvpEventsRead({ req } as never)).toEqual({
      id: { in: [101] },
    });
    expect(await allowRsvpResponsesRead({ req } as never)).toEqual({
      and: [{ user: { equals: 12 } }, { rsvpEvent: { in: [101] } }],
    });
  });
});

describe('complete sent timestamp validation', () => {
  it('accepts only values carrying both a valid date and a time', async () => {
    const { isValidCompleteTimestamp } = await import('../rsvp/timestamps');
    [
      '2026-01-01T12:00:00.000Z',
      '2026-01-01 12:00:00',
      '2026-01-01T12:00',
      new Date('2026-01-01T12:00:00.000Z'),
    ].forEach((value) => {
      expect(isValidCompleteTimestamp(value)).toBe(true);
    });
    [
      '2026-01-01 10:00:00   Z',
      '12:34',
      '12:34:56',
      '2026-01-01',
      '2026-13-99T12:00:00Z',
      '2026-01-01T99:99:00Z',
      'garbage',
      '   ',
      null,
      undefined,
    ].forEach((value) => {
      expect(isValidCompleteTimestamp(value)).toBe(false);
    });
  });
});
