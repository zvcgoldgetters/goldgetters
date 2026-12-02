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
  { label: 'Administrator', value: 'administrator' },
  { label: 'Director', value: 'director' },
  { label: 'Team Manager', value: 'team-manager' },
  { label: 'Treasurer', value: 'treasurer' },
  { label: 'Editor', value: 'editor' },
  { label: 'Member', value: 'member' },
];

const validUserRoles = new Set<string>(userRoles);

export function isUserRole(value: unknown): value is UserRole {
  return typeof value === 'string' && validUserRoles.has(value);
}

export function isValidUserRoleValue(value: string): boolean {
  return validUserRoles.has(value);
}
