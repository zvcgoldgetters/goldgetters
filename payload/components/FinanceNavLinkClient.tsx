'use client';

import { Link } from '@payloadcms/ui';
import { usePathname } from 'next/navigation';

/* eslint-disable shadcn/no-unknown-classes -- Payload supplies these classes in its admin stylesheet. */
const navLinkClass = 'nav__link';
const navIndicatorClass = 'nav__link-indicator';
const navLabelClass = 'nav__link-label';
/* eslint-enable shadcn/no-unknown-classes */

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
      className={navLinkClass}
      href={href}
      prefetch={false}
    >
      {isActive ? (
        <div aria-hidden="true" className={navIndicatorClass} />
      ) : null}
      <span className={navLabelClass}>Financiën</span>
    </Link>
  );
}
