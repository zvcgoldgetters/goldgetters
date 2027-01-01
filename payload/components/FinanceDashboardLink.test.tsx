import { cleanup, render, screen } from '@testing-library/react';
import type { Payload, ServerProps } from 'payload';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { UserRole } from '../access/roles';
import { FinanceDashboardLink } from './FinanceDashboardLink';

vi.mock('@payloadcms/ui', () => ({
  Card: ({
    buttonAriaLabel,
    href,
    id,
    title,
  }: {
    buttonAriaLabel?: string;
    href?: string;
    id?: string;
    title: string;
  }) => (
    <div id={id}>
      <a aria-label={buttonAriaLabel} href={href}>
        {title}
      </a>
    </div>
  ),
}));

const payload = {
  config: { routes: { admin: '/admin' } },
} as unknown as Payload;

type DashboardUser = ServerProps['user'];

function renderDashboard(roles?: UserRole[]) {
  const user =
    roles === undefined ? undefined : ({ roles } as unknown as DashboardUser);

  return render(<FinanceDashboardLink payload={payload} user={user} />);
}

afterEach(cleanup);

describe('FinanceDashboardLink', () => {
  it.each(['administrator', 'treasurer', 'member'] as const)(
    'shows the finance dashboard card to %s users',
    (role) => {
      renderDashboard([role]);

      const link = screen.getByRole('link', {
        name: 'Open financieel overzicht',
      });
      expect(link.getAttribute('href')).toBe('/admin/finance');
      expect(link.textContent).toBe('Financieel overzicht');
      expect(screen.getByRole('heading', { name: 'Financiën' })).toBeTruthy();
    },
  );

  it('portals the finance card into the Financiën dashboard group when present', () => {
    const user = { roles: ['administrator'] } as unknown as DashboardUser;
    /* eslint-disable shadcn/no-unknown-classes -- Payload supplies these classes in its admin stylesheet. */
    const { container } = render(
      <>
        <div className="collections__group">
          <h2 className="collections__label">Financiën</h2>
          <ul className="collections__card-list" data-testid="finance-list" />
        </div>
        <div data-testid="after-dashboard">
          <FinanceDashboardLink payload={payload} user={user} />
        </div>
      </>,
    );
    /* eslint-enable shadcn/no-unknown-classes */

    const cardList = screen.getByTestId('finance-list');
    const afterDashboard = screen.getByTestId('after-dashboard');
    const card = cardList.querySelector('#card-finance');
    expect(card).toBeTruthy();
    expect(afterDashboard.querySelector('#card-finance')).toBeNull();
    expect(container.querySelectorAll('#card-finance')).toHaveLength(1);
    expect(card?.querySelector('a[href="/admin/finance"]')?.textContent).toBe(
      'Financieel overzicht',
    );
  });

  it.each([
    ['director', ['director']],
    ['editor', ['editor']],
    ['team-manager', ['team-manager']],
    ['no roles', []],
    ['anonymous', undefined],
  ] as const)('hides the link for %s users', (_label, roles) => {
    const { container } = renderDashboard(roles as unknown as UserRole[]);

    expect(container.firstChild).toBeNull();
  });
});
