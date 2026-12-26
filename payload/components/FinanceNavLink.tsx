import type { ServerProps } from 'payload';
import { formatAdminURL } from 'payload/shared';
import { hasAnyRole } from '../access/roles';
import { financeNavRoles } from '../finance/roles';
import { FinanceNavLinkAnchor } from './FinanceNavLinkClient';
import styles from './FinanceNavLink.module.scss';

type FinanceNavLinkProps = Pick<ServerProps, 'payload' | 'user'>;

export function FinanceNavLink({ payload, user }: FinanceNavLinkProps) {
  if (!hasAnyRole(user, financeNavRoles)) {
    return null;
  }

  const href = formatAdminURL({
    adminRoute: payload.config.routes.admin,
    path: '/finance',
  });

  return (
    <div className={styles.navLink} data-finance-nav-link>
      <FinanceNavLinkAnchor href={href} />
    </div>
  );
}
