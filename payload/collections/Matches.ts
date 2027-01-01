import { ADMIN_GROUPS } from './admin-groups';
import type {
  CollectionConfig,
  RelationshipFieldValidation,
  SelectFieldValidation,
} from 'payload';
import {
  createCollectionAccess,
  extractRelationId,
  hasAnyAssignedRole,
  hideFromAdminUnlessRoles,
  isTeamManager,
} from '../access/roles';
import { relationship } from './shared';
import {
  revalidateMatchesAfterChange,
  revalidateMatchesAfterDelete,
  revalidateStatisticsAfterChange,
  revalidateStatisticsAfterDelete,
} from './revalidation';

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
    return 'Een speler kan maar één keer aan dezelfde wedstrijd deelnemen.';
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
    return 'Assists kunnen alleen bij doelpunten of eigen doelpunten van de tegenstander worden geregistreerd.';
  }

  const assistPlayerId = extractRelationId(value);
  const playerId = extractRelationId(sibling?.player);
  if (assistPlayerId !== undefined && assistPlayerId === playerId) {
    return 'Een speler kan geen assist geven op zijn eigen doelpunt.';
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
    return 'Een eigen doelpunt kan alleen bij een doelpunt worden ingesteld.';
  }

  return true;
};

export const Matches: CollectionConfig = {
  slug: 'matches',
  admin: {
    group: ADMIN_GROUPS.clubCompetition,
    useAsTitle: 'title',
    defaultColumns: ['title', 'date', 'status'],
    hidden: hideFromAdminUnlessRoles([
      'administrator',
      'team-manager',
      'treasurer',
    ]),
  },
  access: createCollectionAccess({
    read: hasAnyAssignedRole,
    create: isTeamManager,
    update: isTeamManager,
    delete: isTeamManager,
  }),
  fields: [
    { name: 'title', type: 'text', required: true },
    { name: 'date', type: 'date', required: true },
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
                { label: 'Doelpunt', value: 'goal' },
                { label: 'Gele kaart', value: 'yellow-card' },
                { label: 'Rode kaart', value: 'red-card' },
              ],
            },
            {
              name: 'ownGoal',
              type: 'select',
              required: true,
              defaultValue: 'none',
              options: [
                { label: 'Geen', value: 'none' },
                { label: 'Goldgetters', value: 'goldgetters' },
                { label: 'Tegenstander', value: 'opponent' },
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
  hooks: {
    afterChange: [
      revalidateStatisticsAfterChange,
      revalidateMatchesAfterChange,
    ],
    afterDelete: [
      revalidateStatisticsAfterDelete,
      revalidateMatchesAfterDelete,
    ],
  },
};
