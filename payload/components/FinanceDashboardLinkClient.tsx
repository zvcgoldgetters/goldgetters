'use client';

import { useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { Card } from '@payloadcms/ui';

/* eslint-disable shadcn/no-unknown-classes -- Payload supplies these classes in its admin stylesheet. */
const groupClass = 'collections__group';
const labelClass = 'collections__label';
const cardListClass = 'collections__card-list';
/* eslint-enable shadcn/no-unknown-classes */

const FINANCE_GROUP_LABEL = 'Financiën';
const FINANCE_CARD_TITLE = 'Financieel overzicht';
const FINANCE_CARD_ARIA_LABEL = 'Open financieel overzicht';

function getFinanceCardList(): HTMLElement | null {
  const groups = document.querySelectorAll<HTMLElement>(
    `.${groupClass}:not([data-finance-dashboard-fallback="true"])`,
  );
  const match = Array.from(groups).find(
    (group) =>
      group.querySelector(`.${labelClass}`)?.textContent.trim() ===
      FINANCE_GROUP_LABEL,
  );
  return match?.querySelector<HTMLElement>(`.${cardListClass}`) ?? null;
}

function subscribeToFinanceCardList(onChange: () => void) {
  const observer = new MutationObserver(onChange);
  observer.observe(document.body, { childList: true, subtree: true });
  return () => observer.disconnect();
}

export function FinanceDashboardLinkAnchor({ href }: { href: string }) {
  const cardList = useSyncExternalStore(
    subscribeToFinanceCardList,
    getFinanceCardList,
    () => null,
  );

  const item = (
    <li>
      <Card
        buttonAriaLabel={FINANCE_CARD_ARIA_LABEL}
        href={href}
        id="card-finance"
        title={FINANCE_CARD_TITLE}
        titleAs="h3"
      />
    </li>
  );

  if (cardList) {
    return createPortal(item, cardList);
  }

  return (
    <section
      aria-labelledby="finance-dashboard-link-heading"
      className={groupClass}
      data-finance-dashboard-fallback="true"
    >
      <h2 className={labelClass} id="finance-dashboard-link-heading">
        {FINANCE_GROUP_LABEL}
      </h2>
      <ul className={cardListClass}>{item}</ul>
    </section>
  );
}
