import {
  ValidationError,
  type CollectionBeforeChangeHook,
  type CollectionBeforeValidateHook,
  type CollectionConfig,
} from 'payload';
import {
  createCollectionAccess,
  denyAllField,
  extractRelationId,
  hideFromAdminUnlessRoles,
} from '../access/roles';
import {
  allowRsvpResponsesCreate,
  allowRsvpResponsesDelete,
  allowRsvpResponsesRead,
  allowRsvpResponsesUpdate,
  isRsvpEventManagerRequest,
  isRsvpInviteeOrManagerField,
  isRsvpManagerForResponseField,
} from '../access/rsvp';
import { relationship } from './shared';
import { isValidCompleteTimestamp } from '../rsvp/timestamps';

function hasOwnProperty(record: Record<string, unknown>, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(record, key);
}

function normalizeOptionalText(value: unknown): unknown {
  if (typeof value !== 'string') {
    return value;
  }

  const trimmed = value.trim();
  return trimmed.length === 0 ? null : trimmed;
}

function parseTimestamp(value: unknown): number | null {
  if (!isValidCompleteTimestamp(value)) {
    return null;
  }

  if (value instanceof Date) {
    return value.getTime();
  }

  return new Date(String(value)).getTime();
}

function throwValidationError(path: string, message: string): never {
  throw new ValidationError({
    collection: 'rsvp-responses',
    errors: [{ message, path }],
  });
}

type HookReq = Parameters<CollectionBeforeValidateHook>[0]['req'];

async function validateRsvpEventConstraints(args: {
  effectiveResponse: unknown;
  operation: 'create' | 'update';
  req: HookReq;
  rsvpEventId: number | string | undefined;
}): Promise<void> {
  const { effectiveResponse, operation, req, rsvpEventId } = args;
  if (rsvpEventId === undefined) {
    return;
  }

  const rsvpEventDoc = await req.payload.findByID({
    collection: 'rsvp-events',
    depth: 0,
    id: rsvpEventId,
    overrideAccess: true,
    req,
  });

  if (effectiveResponse === 'maybe' && rsvpEventDoc.allowMaybe === false) {
    throwValidationError(
      'response',
      'Maybe responses are disabled for this RSVP event.',
    );
  }

  if (
    operation !== 'update' ||
    !req.user ||
    (await isRsvpEventManagerRequest(req))
  ) {
    return;
  }

  if (parseTimestamp(rsvpEventDoc.invitationSentAt) === null) {
    throwValidationError(
      'response',
      'Invitations have not been sent for this RSVP event yet.',
    );
  }

  const matchId = extractRelationId(rsvpEventDoc.match);
  if (matchId !== undefined) {
    const schedule = await req.payload.findByID({
      collection: 'matches',
      id: matchId,
      depth: 0,
      overrideAccess: true,
      req,
    });

    if (schedule.status === 'cancelled') {
      throwValidationError(
        'response',
        'Cannot update response for a cancelled match.',
      );
    }

    // The response deadline is the start of the match.
    const deadlineTimestamp = parseTimestamp(schedule.date);
    if (deadlineTimestamp !== null && Date.now() > deadlineTimestamp) {
      throwValidationError('response', 'RSVP response deadline has passed.');
    }
  }
}

const validateRsvpResponseBeforeValidate: CollectionBeforeValidateHook =
  async ({ data, operation, originalDoc, req }) => {
    if (!data) {
      return data;
    }

    const nextData: Record<string, unknown> = hasOwnProperty(data, 'tokenHash')
      ? { ...data, tokenHash: normalizeOptionalText(data.tokenHash) }
      : { ...data };
    const previousDoc = originalDoc as Record<string, unknown> | undefined;
    const previousEventId = extractRelationId(previousDoc?.rsvpEvent);
    const submittedEventId = hasOwnProperty(nextData, 'rsvpEvent')
      ? extractRelationId(nextData.rsvpEvent)
      : undefined;

    if (
      operation === 'update' &&
      previousEventId !== undefined &&
      submittedEventId !== undefined &&
      submittedEventId !== previousEventId
    ) {
      throwValidationError(
        'rsvpEvent',
        'RSVP event cannot be changed after creation.',
      );
    }

    const effectiveRsvpEvent = hasOwnProperty(nextData, 'rsvpEvent')
      ? nextData.rsvpEvent
      : previousDoc?.rsvpEvent;
    const effectiveResponse = hasOwnProperty(nextData, 'response')
      ? nextData.response
      : previousDoc?.response;

    await validateRsvpEventConstraints({
      effectiveResponse,
      operation,
      req,
      rsvpEventId:
        operation === 'update' && previousEventId !== undefined
          ? previousEventId
          : extractRelationId(effectiveRsvpEvent),
    });

    return nextData;
  };

const preserveResponseOwnershipBeforeChange: CollectionBeforeChangeHook = ({
  data,
  operation,
  originalDoc,
}) => {
  if (operation !== 'update' || !hasOwnProperty(data, 'user')) {
    return data;
  }

  const previousUser = extractRelationId(
    (originalDoc as { user?: unknown } | undefined)?.user,
  );
  const submittedUser = extractRelationId(data.user);
  if (
    previousUser !== undefined &&
    submittedUser !== undefined &&
    previousUser !== submittedUser
  ) {
    throwValidationError(
      'user',
      'RSVP response ownership cannot be changed after creation.',
    );
  }

  return data;
};

const trackRespondedAtBeforeChange: CollectionBeforeChangeHook = ({
  data,
  operation,
  originalDoc,
}) => {
  const previousDoc = originalDoc as
    { respondedAt?: unknown; response?: unknown } | undefined;
  const shouldStampOnCreate =
    operation === 'create' &&
    (data.respondedAt === undefined || data.respondedAt === null) &&
    data.response !== undefined &&
    data.response !== 'none';
  const shouldStampOnUpdate =
    operation === 'update' &&
    data.response !== undefined &&
    data.response !== previousDoc?.response &&
    (data.respondedAt === undefined ||
      data.respondedAt === previousDoc?.respondedAt);

  if (!shouldStampOnCreate && !shouldStampOnUpdate) {
    return data;
  }

  return {
    ...data,
    respondedAt: new Date().toISOString(),
  };
};

export const RsvpResponses: CollectionConfig = {
  slug: 'rsvp-responses',
  admin: {
    defaultColumns: ['rsvpEvent', 'user', 'response', 'respondedAt'],
    hidden: hideFromAdminUnlessRoles(['administrator', 'team-manager']),
  },
  indexes: [{ fields: ['rsvpEvent', 'user'], unique: true }],
  access: createCollectionAccess({
    read: allowRsvpResponsesRead,
    create: allowRsvpResponsesCreate,
    update: allowRsvpResponsesUpdate,
    delete: allowRsvpResponsesDelete,
  }),
  hooks: {
    beforeValidate: [validateRsvpResponseBeforeValidate],
    beforeChange: [
      preserveResponseOwnershipBeforeChange,
      trackRespondedAtBeforeChange,
    ],
  },
  fields: [
    relationship('rsvpEvent', 'rsvp-events', {
      required: true,
      index: true,
      access: {
        create: isRsvpManagerForResponseField,
        update: denyAllField,
      },
    }),
    relationship('user', 'users', {
      required: true,
      index: true,
      access: {
        create: isRsvpManagerForResponseField,
        update: isRsvpManagerForResponseField,
      },
    }),
    {
      name: 'response',
      type: 'select',
      required: true,
      defaultValue: 'none',
      options: [
        { label: 'Yes', value: 'yes' },
        { label: 'No', value: 'no' },
        { label: 'Maybe', value: 'maybe' },
        { label: 'No response', value: 'none' },
      ],
    },
    {
      name: 'comment',
      type: 'textarea',
      access: {
        read: isRsvpInviteeOrManagerField,
      },
    },
    {
      name: 'invitedAt',
      type: 'date',
      admin: {
        readOnly: true,
      },
      access: {
        read: isRsvpInviteeOrManagerField,
        create: denyAllField,
        update: denyAllField,
      },
    },
    {
      name: 'receivedAt',
      type: 'date',
      admin: {
        readOnly: true,
      },
      access: {
        read: isRsvpInviteeOrManagerField,
        create: denyAllField,
        update: denyAllField,
      },
    },
    {
      name: 'respondedAt',
      type: 'date',
      admin: {
        readOnly: true,
      },
      access: {
        create: denyAllField,
        update: denyAllField,
      },
    },
    {
      name: 'tokenHash',
      type: 'text',
      unique: true,
      index: true,
      admin: {
        hidden: true,
      },
      access: {
        read: denyAllField,
        create: denyAllField,
        update: denyAllField,
      },
    },
    {
      name: 'tokenExpiresAt',
      type: 'date',
      admin: {
        readOnly: true,
      },
      access: {
        read: isRsvpManagerForResponseField,
        create: denyAllField,
        update: denyAllField,
      },
    },
    {
      name: 'tokenRevokedAt',
      type: 'date',
      admin: {
        readOnly: true,
      },
      access: {
        read: isRsvpManagerForResponseField,
        create: denyAllField,
        update: denyAllField,
      },
    },
    {
      name: 'tokenLastUsedAt',
      type: 'date',
      admin: {
        readOnly: true,
      },
      access: {
        read: isRsvpManagerForResponseField,
        create: denyAllField,
        update: denyAllField,
      },
    },
  ],
};
