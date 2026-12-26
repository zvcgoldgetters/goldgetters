'use client';

import { Link } from '@payloadcms/ui';
import { usePathname } from 'next/navigation';
import styles from './FinanceNavLink.module.scss';

export function FinanceNavLinkAnchor({ href }: { href: string }) {
  const pathname = usePathname();
  const normalizedHref = href.replace(/\/+$/, '');
  const normalizedPath =
    typeof pathname === 'string' ? pathname.replace(/\/+$/, '') : '';
  const isActive =
    normalizedPath === normalizedHref ||
    normalizedPath.startsWith(`${normalizedHref}/`);

  return (
    <Link
      aria-current={isActive ? 'page' : undefined}
      className={isActive ? styles.active : undefined}
      href={href}
      prefetch={false}
    >
      {isActive ? (
        <div aria-hidden="true" className={styles.indicator} />
      ) : null}
      Financiën
    </Link>
  );
}
