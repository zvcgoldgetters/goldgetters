import { ADMIN_GROUPS } from './admin-groups';
import type { CollectionConfig } from 'payload';
import {
  allowRolesOrActivePlayer,
  createCollectionAccess,
  hideFromAdminUnlessRoles,
  isDirector,
  isDirectorField,
} from '../access/roles';
import { relationship } from './shared';
import {
  revalidateStatisticsAfterChange,
  revalidateStatisticsAfterDelete,
  revalidateTeamAfterChange,
  revalidateTeamAfterDelete,
} from './revalidation';

export const Players: CollectionConfig = {
  slug: 'players',
  admin: {
    group: ADMIN_GROUPS.clubCompetition,
    useAsTitle: 'name',
    defaultColumns: ['name', 'status'],
    hidden: hideFromAdminUnlessRoles([
      'administrator',
      'director',
      'treasurer',
    ]),
  },
  access: createCollectionAccess({
    read: allowRolesOrActivePlayer([
      'administrator',
      'director',
      'team-manager',
      'treasurer',
      'member',
    ]),
    create: isDirector,
    update: isDirector,
    delete: isDirector,
  }),
  fields: [
    { name: 'name', type: 'text', required: true },
    relationship('user', 'users', {
      hasMany: false,
      access: {
        create: isDirectorField,
        read: isDirectorField,
        update: isDirectorField,
      },
    }),
    {
      name: 'status',
      type: 'select',
      required: true,
      defaultValue: 'active',
      options: ['active', 'reserve', 'inactive', 'historical'],
    },
    { name: 'shirtNumber', type: 'number' },
    relationship('photo', 'media'),
    {
      name: 'position',
      type: 'select',
      options: ['goalkeeper', 'outfield'],
    },
    {
      name: 'clubRole',
      type: 'select',
      options: ['captain', 'chairman', 'secretary', 'webmaster', 'player'],
    },
    {
      name: 'licenseStatus',
      type: 'select',
      options: ['player', 'none'],
    },
    { name: 'joinedAt', type: 'date' },
    {
      name: 'birthDate',
      type: 'date',
      access: {
        read: isDirectorField,
      },
    },
  ],
  hooks: {
    afterChange: [revalidateStatisticsAfterChange, revalidateTeamAfterChange],
    afterDelete: [revalidateStatisticsAfterDelete, revalidateTeamAfterDelete],
  },
};
