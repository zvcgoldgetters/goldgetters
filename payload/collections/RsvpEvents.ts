import {
  APIError,
  type CollectionAfterDeleteHook,
  type CollectionBeforeChangeHook,
  type CollectionBeforeDeleteHook,
  type CollectionConfig,
  type TypeWithID,
} from 'payload';
import {
  allowRolesField,
  createCollectionAccess,
  denyAllField,
  extractRelationId,
  hideFromAdminUnlessRoles,
  isTeamManager,
} from '../access/roles';
import { allowRsvpEventsRead, allowRsvpEventsUpdate } from '../access/rsvp';
import { relationship } from './shared';
import { attendingNames, openRsvps } from './rsvpEndpoints';

const conflictStatusCode = 409;

const preserveMatchWithRsvpHistory: CollectionBeforeChangeHook = async ({
  data,
  operation,
  originalDoc,
  req,
}) => {
  if (operation !== 'update' || !hasOwnProperty(data, 'match')) {
    return data;
  }

  const previousMatch = extractRelationId(
    (originalDoc as { match?: unknown } | undefined)?.match,
  );
  const submittedMatch = extractRelationId(data.match);
  if (
    previousMatch === undefined ||
    submittedMatch === undefined ||
    previousMatch === submittedMatch
  ) {
    return data;
  }

  const eventId = extractRelationId(
    (originalDoc as { id?: unknown } | undefined)?.id,
  );
  if (eventId === undefined) {
    return data;
  }
  const { totalDocs } = await req.payload.count({
    collection: 'rsvp-responses',
    overrideAccess: true,
    req,
    where: { rsvpEvent: { equals: eventId } },
  });

  if (totalDocs > 0) {
    throw new APIError(
      'Cannot change the match of an RSVP event that already has responses.',
      conflictStatusCode,
      null,
      true,
    );
  }

  return data;
};

function hasOwnProperty(record: Record<string, unknown>, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(record, key);
}

const preventDeleteWithRsvpResponses: CollectionBeforeDeleteHook = async ({
  id,
  req,
}) => {
  const { totalDocs } = await req.payload.count({
    collection: 'rsvp-responses',
    overrideAccess: true,
    req,
    where: {
      rsvpEvent: { equals: id },
    },
  });

  if (totalDocs > 0) {
    throw new APIError(
      'Cannot delete an RSVP event while RSVP responses exist. Cancel the event or delete its RSVP responses first.',
      conflictStatusCode,
      null,
      true,
    );
  }
};

const resetMatchRsvpSetupPendingAfterDelete: CollectionAfterDeleteHook<
  TypeWithID & {
    match?: unknown;
  }
> = async ({ doc, req }) => {
  if (req.context.skipRsvpPendingReset) {
    return doc;
  }
  const matchId = extractRelationId(doc.match);
  if (matchId === undefined) {
    return doc;
  }
  await req.payload.update({
    collection: 'matches',
    id: matchId,
    data: { rsvpSetupPending: true },
    overrideAccess: true,
    req,
  });
  return doc;
};

export const RsvpEvents: CollectionConfig = {
  slug: 'rsvp-events',
  endpoints: [openRsvps, attendingNames],
  admin: {
    useAsTitle: 'displayTitle',
    components: {
      edit: {
        beforeDocumentControls: ['/payload/components/OpenRsvps#OpenRsvps'],
      },
    },
    defaultColumns: ['displayTitle', 'match', 'invitationSentAt'],
    hidden: hideFromAdminUnlessRoles(['administrator', 'team-manager']),
  },
  access: createCollectionAccess({
    read: allowRsvpEventsRead,
    create: isTeamManager,
    update: allowRsvpEventsUpdate,
    delete: isTeamManager,
  }),
  hooks: {
    beforeChange: [preserveMatchWithRsvpHistory],
    beforeDelete: [preventDeleteWithRsvpResponses],
    afterDelete: [resetMatchRsvpSetupPendingAfterDelete],
  },
  fields: [
    {
      name: 'displayTitle',
      type: 'text',
      virtual: 'match.title',
      admin: { readOnly: true },
      access: { create: denyAllField, update: denyAllField },
    },
    relationship('match', 'matches', {
      required: true,
      unique: true,
      index: true,
      access: {
        update: allowRolesField(['administrator', 'team-manager']),
      },
    }),
    {
      name: 'allowMaybe',
      type: 'checkbox',
      defaultValue: true,
    },
    {
      name: 'invitationSentAt',
      type: 'date',
      admin: {
        readOnly: true,
      },
      access: {
        create: denyAllField,
        update: denyAllField,
      },
    },
  ],
};
