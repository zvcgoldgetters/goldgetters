import type { CollectionConfig } from 'payload';
import { denyAll } from '../access/roles';

// Private rolling quota ledger. Expired entries are removed during issuance.
export const AuthLoginRequests: CollectionConfig = {
  slug: 'auth-login-requests',
  admin: { hidden: true },
  access: { create: denyAll, read: denyAll, update: denyAll, delete: denyAll },
  fields: [
    { name: 'requestKey', type: 'text', required: true, unique: true },
    { name: 'email', type: 'text', required: true, index: true },
    { name: 'clientIp', type: 'text', required: true, index: true },
    { name: 'requestedAt', type: 'date', required: true, index: true },
    { name: 'emailAllowed', type: 'checkbox', required: true },
  ],
};
