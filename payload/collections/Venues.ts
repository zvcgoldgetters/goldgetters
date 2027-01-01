import { ADMIN_GROUPS } from './admin-groups';
import type { CollectionConfig } from 'payload';
import {
  allowRoles,
  createCollectionAccess,
  hideFromAdminUnlessRoles,
  isTeamManager,
} from '../access/roles';
import { relationship, slugField } from './shared';
import {
  revalidateMatchesAfterChange,
  revalidateMatchesAfterDelete,
  revalidateStatisticsAfterChange,
  revalidateStatisticsAfterDelete,
} from './revalidation';

export const Venues: CollectionConfig = {
  slug: 'venues',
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
  fields: [
    { name: 'name', type: 'text', required: true },
    slugField('name'),
    { name: 'address', type: 'textarea' },
    { name: 'mapUrl', type: 'text' },
    relationship('image', 'media'),
    { name: 'legacyVenueId', type: 'number' },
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
