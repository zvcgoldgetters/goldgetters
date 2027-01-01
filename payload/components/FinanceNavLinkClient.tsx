'use client';

import { useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { Link } from '@payloadcms/ui';
import { usePathname } from 'next/navigation';

/* eslint-disable shadcn/no-unknown-classes -- Payload supplies these classes in its admin stylesheet. */
const navLinkClass = 'nav__link';
const navIndicatorClass = 'nav__link-indicator';
const navLabelClass = 'nav__link-label';
/* eslint-enable shadcn/no-unknown-classes */

const getFinanceGroup = () =>
  document.querySelector<HTMLElement>(
    '#nav-group-Financiën .nav-group__content',
  );

function subscribeToFinanceGroup(onChange: () => void) {
  const observer = new MutationObserver(onChange);
  observer.observe(document.body, { childList: true, subtree: true });
  return () => observer.disconnect();
}

export function FinanceNavLinkAnchor({ href }: { href: string }) {
  const pathname = usePathname();
  const financeGroup = useSyncExternalStore(
    subscribeToFinanceGroup,
    getFinanceGroup,
    () => null,
  );
  const normalizedHref = href.replace(/\/+$/, '');
  const normalizedPath =
    typeof pathname === 'string' ? pathname.replace(/\/+$/, '') : '';
  const isActive =
    normalizedPath === normalizedHref ||
    normalizedPath.startsWith(`${normalizedHref}/`);

  const link = (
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

  return financeGroup ? createPortal(link, financeGroup) : link;
}
