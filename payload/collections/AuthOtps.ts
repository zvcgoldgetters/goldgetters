import type { CollectionConfig } from 'payload';
import { denyAll } from '../access/roles';

/**
 * Internal-only storage for single-use, hashed passwordless login OTPs.
 * Never exposed through Admin or REST/GraphQL APIs.
 */
export const AuthOtps: CollectionConfig = {
  slug: 'auth-otps',
  admin: { hidden: true },
  access: {
    create: denyAll,
    read: denyAll,
    update: denyAll,
    delete: denyAll,
  },
  fields: [
    {
      name: 'email',
      type: 'text',
      required: true,
      index: true,
    },
    {
      name: 'codeHash',
      type: 'text',
      required: true,
    },
    {
      name: 'expiresAt',
      type: 'date',
      required: true,
      index: true,
    },
    {
      name: 'consumedAt',
      type: 'date',
    },
    {
      name: 'attempts',
      type: 'number',
      required: true,
      defaultValue: 0,
    },
    {
      name: 'requestedIp',
      type: 'text',
      index: true,
    },
  ],
};
