import { ADMIN_GROUPS } from './admin-groups';
import type { CollectionConfig } from 'payload';
import {
  allowEditorialOwnerOrAdmin,
  createCollectionAccess,
  hideFromAdminUnlessRoles,
  isEditorial,
} from '../access/roles';
import {
  displayAttributionField,
  immutableOwnerField,
  relationship,
} from './shared';
import {
  revalidateAlbumsAfterChange,
  revalidateAlbumsAfterDelete,
} from './revalidation';

export const Albums: CollectionConfig = {
  slug: 'albums',
  versions: { drafts: true },
  admin: {
    group: ADMIN_GROUPS.content,
    useAsTitle: 'title',
    hidden: hideFromAdminUnlessRoles(['administrator', 'editor']),
  },
  access: createCollectionAccess({
    read: isEditorial,
    create: isEditorial,
    update: allowEditorialOwnerOrAdmin('owner'),
    delete: allowEditorialOwnerOrAdmin('owner'),
    readVersions: isEditorial,
  }),
  hooks: {
    afterChange: [revalidateAlbumsAfterChange],
    afterDelete: [revalidateAlbumsAfterDelete],
  },
  fields: [
    { name: 'title', type: 'text', required: true },
    { name: 'eventDate', type: 'date' },
    relationship('match', 'matches'),
    immutableOwnerField(),
    displayAttributionField('photographer'),
    relationship('photos', 'media', { hasMany: true }),
  ],
};
