import { render, screen, within } from '@testing-library/react';
import type { AnchorHTMLAttributes } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { FinanceNavLinkAnchor } from './FinanceNavLinkClient';

/* eslint-disable shadcn/no-unknown-classes -- These classes are supplied by Payload's admin navigation. */

vi.mock('next/navigation', () => ({
  usePathname: () => '/admin/finance',
}));

vi.mock('@payloadcms/ui', () => ({
  Link: ({
    children,
    prefetch: _prefetch,
    ...props
  }: AnchorHTMLAttributes<HTMLAnchorElement> & { prefetch?: boolean }) => (
    <a {...props}>{children}</a>
  ),
}));

describe('FinanceNavLinkAnchor', () => {
  it('places the finance overview link inside the Financiën group', async () => {
    const { container } = render(
      <>
        <nav>
          <div className="nav-group" id="nav-group-Financiën">
            <div className="nav-group__content">
              <div id="nav-bookings">Boekingen</div>
            </div>
          </div>
        </nav>
        <FinanceNavLinkAnchor href="/admin/finance" />
      </>,
    );

    const financeGroup = document.querySelector<HTMLElement>(
      '#nav-group-Financiën .nav-group__content',
    );
    expect(financeGroup).not.toBeNull();
    const financeLink = await within(financeGroup as HTMLElement).findByRole(
      'link',
      { name: 'Financiën' },
    );
    expect(financeLink.getAttribute('href')).toBe('/admin/finance');
    expect(financeLink.getAttribute('aria-current')).toBe('page');
    expect(container.querySelector(':scope > a')).toBeNull();
  });

  it('keeps the link visible when the bookings group is unavailable', () => {
    render(<FinanceNavLinkAnchor href="/admin/finance" />);

    expect(
      screen.getByRole('link', { name: 'Financiën' }).getAttribute('href'),
    ).toBe('/admin/finance');
  });
});
