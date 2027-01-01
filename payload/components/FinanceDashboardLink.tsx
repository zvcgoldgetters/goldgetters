import type { ServerProps } from 'payload';
import { formatAdminURL } from 'payload/shared';
import { hasAnyRole } from '../access/roles';
import { financeNavRoles } from '../finance/roles';
import { FinanceDashboardLinkAnchor } from './FinanceDashboardLinkClient';

type FinanceDashboardLinkProps = Pick<ServerProps, 'payload' | 'user'>;

export function FinanceDashboardLink({
  payload,
  user,
}: FinanceDashboardLinkProps) {
  if (!hasAnyRole(user, financeNavRoles)) {
    return null;
  }

  const href = formatAdminURL({
    adminRoute: payload.config.routes.admin,
    path: '/finance',
  });

  return <FinanceDashboardLinkAnchor href={href} />;
}
