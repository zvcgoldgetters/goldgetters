import {
  APIError,
  type CollectionBeforeChangeHook,
  type CollectionBeforeDeleteHook,
  type CollectionBeforeValidateHook,
  type CollectionConfig,
} from 'payload';
import {
  allowRolesField,
  createCollectionAccess,
  denyAllField,
  hideFromAdminUnlessRoles,
  isTeamManager,
} from '../access/roles';
import { allowRsvpEventsRead, allowRsvpEventsUpdate } from '../access/rsvp';
import { relationship } from './shared';

const conflictStatusCode = 409;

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

const applyRsvpEventDefaultsBeforeValidate: CollectionBeforeValidateHook = ({
  data,
  operation,
  req,
}) => {
  if (operation !== 'create' || !data) {
    return data;
  }

  const defaultOrganizers =
    (!Array.isArray(data.organizers) || data.organizers.length === 0) &&
    req.user?.id !== undefined
      ? { organizers: [req.user.id] }
      : {};

  return {
    ...data,
    ...defaultOrganizers,
  };
};

const trackInvitationSentAtBeforeChange: CollectionBeforeChangeHook = ({
  data,
  operation,
  originalDoc,
}) => {
  const previousDoc = originalDoc as
    { invitationSentAt?: unknown; invitationStatus?: unknown } | undefined;
  const isTransitioningToSent =
    data.invitationStatus === 'sent' &&
    (operation === 'create' || previousDoc?.invitationStatus !== 'sent');
  const hasExplicitSentAt =
    data.invitationSentAt !== undefined &&
    data.invitationSentAt !== null &&
    data.invitationSentAt !== previousDoc?.invitationSentAt;

  if (!isTransitioningToSent || hasExplicitSentAt) {
    return data;
  }

  return {
    ...data,
    invitationSentAt: new Date().toISOString(),
  };
};

export const RsvpEvents: CollectionConfig = {
  slug: 'rsvp-events',
  admin: {
    useAsTitle: 'displayTitle',
    defaultColumns: ['displayTitle', 'match', 'invitationStatus'],
    hidden: hideFromAdminUnlessRoles(['administrator', 'team-manager']),
  },
  access: createCollectionAccess({
    read: allowRsvpEventsRead,
    create: isTeamManager,
    update: allowRsvpEventsUpdate,
    delete: isTeamManager,
  }),
  hooks: {
    beforeValidate: [applyRsvpEventDefaultsBeforeValidate],
    beforeChange: [trackInvitationSentAtBeforeChange],
    beforeDelete: [preventDeleteWithRsvpResponses],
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
    relationship('organizers', 'users', { hasMany: true }),
    {
      name: 'allowMaybe',
      type: 'checkbox',
      defaultValue: true,
    },
    {
      name: 'guestListVisibility',
      type: 'select',
      required: true,
      defaultValue: 'invitees',
      options: [
        { label: 'Invitees', value: 'invitees' },
        { label: 'Organizers only', value: 'organizers' },
        { label: 'Hidden', value: 'hidden' },
      ],
    },
    {
      name: 'invitationStatus',
      type: 'select',
      required: true,
      defaultValue: 'draft',
      options: [
        { label: 'Draft', value: 'draft' },
        { label: 'Ready for review', value: 'review' },
        { label: 'Sent', value: 'sent' },
      ],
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
