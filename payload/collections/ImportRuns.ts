import { ADMIN_GROUPS } from './admin-groups';
import type { CollectionConfig } from 'payload';
import {
  createCollectionAccess,
  hideFromAdminUnlessRoles,
  isAdministrator,
} from '../access/roles';

/** Import reports contain migration metadata and are visible only to administrators. */

export const ImportRuns: CollectionConfig = {
  slug: 'import-runs',
  admin: {
    group: ADMIN_GROUPS.systemMigration,
    useAsTitle: 'runId',
    hidden: hideFromAdminUnlessRoles(['administrator']),
  },
  access: createCollectionAccess({
    read: isAdministrator,
    create: isAdministrator,
    update: isAdministrator,
    delete: isAdministrator,
  }),
  fields: [
    { name: 'runId', type: 'text', required: true, unique: true },
    { name: 'manifestId', type: 'text', required: true },
    { name: 'environment', type: 'text', required: true },
    { name: 'dryRun', type: 'checkbox', required: true, defaultValue: true },
    {
      name: 'status',
      type: 'select',
      required: true,
      options: ['running', 'completed', 'failed'],
    },
    { name: 'startedAt', type: 'date', required: true },
    { name: 'finishedAt', type: 'date' },
    { name: 'summary', type: 'json' },
  ],
};
