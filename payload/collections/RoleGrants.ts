import { ADMIN_GROUPS } from './admin-groups';
import type {
  CollectionConfig,
  JSONFieldValidation,
  RelationshipFieldValidation,
} from 'payload';
import { denyAll, isUserRole, userRoles } from '../access/roles';

const validateUser: RelationshipFieldValidation = (value) =>
  (value !== null && value !== undefined) || 'Een gebruiker is verplicht.';

const validateRoles: JSONFieldValidation = (value) => {
  if (!Array.isArray(value) || value.length === 0) {
    return 'Selecteer minstens één geldige rol.';
  }
  return value.every(isUserRole) && new Set(value).size === value.length
    ? true
    : 'Rollen moeten geldige, unieke waarden zijn.';
};

// Authoritative server-side role storage. `users.roles` is kept in sync for
// admin display and pre-cutover migration compatibility, but authorization
// resolves roles exclusively from this collection.

export const RoleGrants: CollectionConfig = {
  slug: 'role-grants',
  admin: { group: ADMIN_GROUPS.systemMigration, hidden: true },
  access: { create: denyAll, read: denyAll, update: denyAll, delete: denyAll },
  fields: [
    {
      name: 'user',
      type: 'relationship',
      relationTo: 'users',
      unique: true,
      validate: validateUser,
      index: true,
    },
    {
      name: 'roles',
      type: 'json',
      required: true,
      validate: validateRoles,
      jsonSchema: {
        uri: 'a://b/role-grants.json',
        fileMatch: ['a://b/role-grants.json'],
        schema: {
          type: 'array',
          items: { enum: [...userRoles], type: 'string' },
          uniqueItems: true,
        },
      },
    },
  ],
};
