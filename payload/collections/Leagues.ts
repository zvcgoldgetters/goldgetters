import { ADMIN_GROUPS } from './admin-groups';
import type { CollectionConfig } from 'payload';
import {
  allowRoles,
  createCollectionAccess,
  hideFromAdminUnlessRoles,
  isDirector,
} from '../access/roles';
import { relationship, slugField } from './shared';
import {
  revalidateMatchesAfterChange,
  revalidateMatchesAfterDelete,
  revalidateStatisticsAfterChange,
  revalidateStatisticsAfterDelete,
} from './revalidation';

export const Leagues: CollectionConfig = {
  slug: 'leagues',
  admin: {
    group: ADMIN_GROUPS.clubCompetition,
    useAsTitle: 'name',
    hidden: hideFromAdminUnlessRoles(['administrator', 'director']),
  },
  access: createCollectionAccess({
    read: allowRoles(['administrator', 'director', 'team-manager']),
    create: isDirector,
    update: isDirector,
    delete: isDirector,
  }),
  fields: [
    { name: 'name', type: 'text', required: true },
    slugField('name'),
    { name: 'type', type: 'text' },
    { name: 'website', type: 'text' },
    relationship('logo', 'media'),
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
