import { ADMIN_GROUPS } from './admin-groups';
import type { CollectionConfig, FieldHook } from 'payload';
import {
  createCollectionAccess,
  hideFromAdminUnlessRoles,
  isAdministrator,
} from '../access/roles';

const normalizeEmptyString: FieldHook = ({ value }): unknown => {
  const rawValue: unknown = value;
  if (typeof rawValue === 'string' && rawValue.trim().length === 0) {
    return null;
  }

  return rawValue;
};

export const SourceRecords: CollectionConfig = {
  slug: 'source-records',
  admin: {
    group: ADMIN_GROUPS.systemMigration,
    useAsTitle: 'sourceId',
    defaultColumns: ['sourceId', 'sourceType', 'targetCollection'],
    hidden: hideFromAdminUnlessRoles(['administrator']),
  },
  indexes: [{ fields: ['sourceType', 'sourceId'], unique: true }],
  access: createCollectionAccess({
    read: isAdministrator,
    create: isAdministrator,
    update: isAdministrator,
    delete: isAdministrator,
  }),
  fields: [
    {
      name: 'sourceId',
      type: 'text',
      required: true,
      hooks: { beforeValidate: [normalizeEmptyString] },
      admin: {
        description:
          'Stabiele ID uit de Drupal-bronexport (uniek per brontype).',
      },
    },
    {
      name: 'sourceType',
      type: 'text',
      required: true,
      hooks: { beforeValidate: [normalizeEmptyString] },
      admin: {
        description:
          'Type bronrecord (bijvoorbeeld gebruiker, bestand of nodebundel); samen met de bron-ID uniek.',
      },
    },
    {
      name: 'sourceUpdatedAt',
      type: 'text',
      hooks: { beforeValidate: [normalizeEmptyString] },
      admin: {
        description:
          'Ruwe tijdstempel uit Drupal. Normaliseer deze in importworkflows vóór zoekopdrachten op datum.',
      },
    },
    { name: 'targetCollection', type: 'text', required: true },
    { name: 'targetId', type: 'text', required: true },
    { name: 'importRun', type: 'text' },
  ],
};
