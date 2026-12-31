export const userRoles = [
  'administrator',
  'director',
  'team-manager',
  'treasurer',
  'editor',
  'member',
] as const;

export type UserRole = (typeof userRoles)[number];

export const userRoleOptions: readonly {
  label: string;
  value: UserRole;
}[] = [
  { label: 'Beheerder', value: 'administrator' },
  { label: 'Bestuurder', value: 'director' },
  { label: 'Ploegverantwoordelijke', value: 'team-manager' },
  { label: 'Penningmeester', value: 'treasurer' },
  { label: 'Redacteur', value: 'editor' },
  { label: 'Lid', value: 'member' },
];

const validUserRoles = new Set<string>(userRoles);

export function isUserRole(value: unknown): value is UserRole {
  return typeof value === 'string' && validUserRoles.has(value);
}

export function isValidUserRoleValue(value: string): boolean {
  return validUserRoles.has(value);
}
