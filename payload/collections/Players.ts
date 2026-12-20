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
    useAsTitle: 'name',
    defaultColumns: ['name', 'team', 'status'],
    hidden: hideFromAdminUnlessRoles(['administrator', 'director']),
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
    relationship('team', 'teams'),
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
      name: 'photoImportSuppressed',
      type: 'checkbox',
      defaultValue: false,
      admin: {
        description:
          'Prevent the Drupal import from filling an empty photo. Clear this setting to allow it again.',
      },
      access: {
        create: isDirectorField,
        read: isDirectorField,
        update: isDirectorField,
      },
    },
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
    beforeChange: [
      ({ data, operation, originalDoc, req }) => {
        const changes = data as Record<string, unknown>;
        const previousPhoto = (originalDoc as Record<string, unknown> | null)
          ?.photo;
        const requestedPhoto = changes.photo;
        if (
          operation === 'update' &&
          req.context.skipPlayerPhotoSuppression !== true &&
          Object.hasOwn(changes, 'photo') &&
          requestedPhoto === null &&
          previousPhoto !== null &&
          previousPhoto !== undefined
        ) {
          return { ...changes, photoImportSuppressed: true };
        }
        return data;
      },
    ],
    afterChange: [revalidateStatisticsAfterChange, revalidateTeamAfterChange],
    afterDelete: [revalidateStatisticsAfterDelete, revalidateTeamAfterDelete],
  },
};
