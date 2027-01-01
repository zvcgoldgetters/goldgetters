import { ADMIN_GROUPS } from './admin-groups';
import type { CollectionConfig } from 'payload';
import {
  allowRoles,
  allowRolesField,
  createCollectionAccess,
  hideFromAdminUnlessRoles,
  isTeamManager,
} from '../access/roles';
import {
  revalidateMatchesAfterChange,
  revalidateMatchesAfterDelete,
  revalidateTeamAfterChange,
  revalidateTeamAfterDelete,
} from './revalidation';
import { relationship, slugField } from './shared';

export const Teams: CollectionConfig = {
  slug: 'teams',
  defaultPopulate: {
    name: true,
  },
  admin: {
    group: ADMIN_GROUPS.clubCompetition,
    useAsTitle: 'name',
    hidden: hideFromAdminUnlessRoles(['administrator', 'team-manager']),
  },
  access: createCollectionAccess({
    read: allowRoles(['administrator', 'director', 'team-manager', 'member']),
    create: isTeamManager,
    update: isTeamManager,
    delete: isTeamManager,
  }),
  hooks: {
    afterChange: [revalidateTeamAfterChange, revalidateMatchesAfterChange],
    afterDelete: [revalidateTeamAfterDelete, revalidateMatchesAfterDelete],
  },
  fields: [
    { name: 'name', type: 'text', required: true },
    slugField('name'),
    relationship('league', 'leagues'),
    {
      name: 'contactEmail',
      type: 'email',
      access: {
        read: allowRolesField(['administrator', 'team-manager']),
      },
    },
    {
      name: 'contactPhone',
      type: 'text',
      access: {
        read: allowRolesField(['administrator', 'team-manager']),
      },
    },
    { name: 'website', type: 'text' },
    relationship('image', 'media'),
    relationship('logo', 'media'),
    relationship('kitImage', 'media'),
  ],
};
