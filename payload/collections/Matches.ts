import {
  type CollectionBeforeDeleteHook,
  type CollectionAfterChangeHook,
  type CollectionConfig,
  type RelationshipFieldValidation,
  type SelectFieldValidation,
} from 'payload';
import {
  createCollectionAccess,
  extractRelationId,
  hasAnyAssignedRole,
  hideFromAdminUnlessRoles,
  isTeamManager,
} from '../access/roles';
import { relationship } from './shared';
import { inviteActivePlayers } from '../rsvp/autoInvite';
import { beginMatchCreate, commitMatchCreate } from '../rsvp/matchTransaction';

const maxMatchMinute = 120;

type MatchEventSiblingData = {
  eventType?: unknown;
  ownGoal?: unknown;
  player?: unknown;
};

const validateUniqueAppearances: RelationshipFieldValidation = (value) => {
  if (!Array.isArray(value)) {
    return true;
  }

  const ids = value
    .map((item) => extractRelationId(item))
    .filter((id): id is number | string => id !== undefined);

  if (new Set(ids).size !== ids.length) {
    return 'A player cannot appear more than once in the same match.';
  }

  return true;
};

const validateAssistPlayer: RelationshipFieldValidation = (
  value,
  { siblingData },
) => {
  if (value === null || value === undefined) {
    return true;
  }

  const sibling = siblingData as MatchEventSiblingData | undefined;
  const eventType = sibling?.eventType ?? 'goal';
  const ownGoal = sibling?.ownGoal ?? 'none';

  if (eventType !== 'goal' || ownGoal === 'goldgetters') {
    return 'Assists can only be recorded for goals or opponent own goals.';
  }

  const assistPlayerId = extractRelationId(value);
  const playerId = extractRelationId(sibling?.player);
  if (assistPlayerId !== undefined && assistPlayerId === playerId) {
    return 'A player cannot assist their own goal.';
  }

  return true;
};

const validateOwnGoal: SelectFieldValidation = (value, { siblingData }) => {
  if (!value || value === 'none') {
    return true;
  }

  const sibling = siblingData as MatchEventSiblingData | undefined;
  const eventType = sibling?.eventType ?? 'goal';
  if (eventType !== 'goal') {
    return 'Own goal can only be set on goal events.';
  }

  return true;
};

const createRsvpEvent: CollectionAfterChangeHook<{ id: number }> = async ({
  doc,
  operation,
  req,
}) => {
  if (operation === 'create') {
    const event = await req.payload.create({
      collection: 'rsvp-events',
      data: {
        match: doc.id,
      },
      overrideAccess: true,
      req,
    });
    if (!req.context.skipRsvpAutoInvite) {
      await inviteActivePlayers({ req, rsvpEvent: event });
    }
  }
  return doc;
};

const deleteLinkedEvent: CollectionBeforeDeleteHook = async ({ id, req }) => {
  const linked = await req.payload.find({
    collection: 'rsvp-events',
    depth: 0,
    pagination: false,
    overrideAccess: true,
    req,
    where: { match: { equals: id } },
  });
  await linked.docs.reduce(async (previous, event) => {
    await previous;
    await req.payload.delete({
      collection: 'rsvp-events',
      id: event.id,
      overrideAccess: true,
      req,
    });
  }, Promise.resolve());
};

export const Matches: CollectionConfig = {
  slug: 'matches',
  admin: {
    useAsTitle: 'title',
    defaultColumns: ['date', 'homeTeam', 'awayTeam'],
    hidden: hideFromAdminUnlessRoles(['administrator', 'team-manager']),
  },
  access: createCollectionAccess({
    read: hasAnyAssignedRole,
    create: isTeamManager,
    update: isTeamManager,
    delete: isTeamManager,
  }),
  hooks: {
    beforeOperation: [beginMatchCreate],
    afterOperation: [commitMatchCreate],
    afterChange: [createRsvpEvent],
    beforeDelete: [deleteLinkedEvent],
  },
  fields: [
    { name: 'title', type: 'text', required: true },
    {
      name: 'date',
      type: 'date',
      required: true,
      admin: { date: { pickerAppearance: 'dayAndTime' } },
    },
    relationship('season', 'seasons'),
    relationship('league', 'leagues'),
    relationship('homeTeam', 'teams'),
    relationship('awayTeam', 'teams'),
    relationship('venue', 'venues'),
    { name: 'homeScore', type: 'number' },
    { name: 'awayScore', type: 'number' },
    {
      name: 'status',
      type: 'select',
      options: ['scheduled', 'played', 'postponed', 'cancelled'],
      defaultValue: 'scheduled',
    },
    relationship('appearances', 'players', {
      hasMany: true,
      admin: {
        description:
          'Confirmed players who appeared in this match, used for official appearance statistics.',
      },
      validate: validateUniqueAppearances,
    }),
    {
      name: 'events',
      type: 'array',
      labels: {
        singular: 'Match event',
        plural: 'Match events',
      },
      admin: {
        description:
          'Goals, assists, own goals, and cards in chronological order.',
      },
      fields: [
        {
          type: 'row',
          fields: [
            {
              name: 'eventType',
              type: 'select',
              required: true,
              defaultValue: 'goal',
              options: [
                { label: 'Goal', value: 'goal' },
                { label: 'Yellow card', value: 'yellow-card' },
                { label: 'Red card', value: 'red-card' },
              ],
            },
            {
              name: 'ownGoal',
              type: 'select',
              required: true,
              defaultValue: 'none',
              options: [
                { label: 'None', value: 'none' },
                { label: 'Goldgetters', value: 'goldgetters' },
                { label: 'Opponent', value: 'opponent' },
              ],
              validate: validateOwnGoal,
            },
            {
              name: 'minute',
              type: 'number',
              min: 0,
              max: maxMatchMinute,
            },
          ],
        },
        {
          type: 'row',
          fields: [
            relationship('player', 'players', { hasMany: false, index: true }),
            relationship('assistPlayer', 'players', {
              hasMany: false,
              validate: validateAssistPlayer,
            }),
          ],
        },
        {
          name: 'notes',
          type: 'textarea',
        },
      ],
    },
  ],
};
