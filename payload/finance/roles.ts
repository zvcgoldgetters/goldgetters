import type { AccessArgs } from 'payload';
import { allowRolesOrActivePlayer, type UserRole } from '../access/roles';

export const financeRoles = [
  'administrator',
  'treasurer',
] as const satisfies readonly UserRole[];

export const financeNavRoles = [
  ...financeRoles,
  'member',
] as const satisfies readonly UserRole[];

export function hasFinanceRole(
  roles: readonly UserRole[] | null | undefined,
): boolean {
  if (roles === null || roles === undefined) {
    return false;
  }

  return financeRoles.some((role) => roles.includes(role));
}

export const hasFinanceReadAccess = allowRolesOrActivePlayer(financeRoles);

export async function canReadFinance(args: AccessArgs): Promise<boolean> {
  return Boolean(await hasFinanceReadAccess(args));
}
