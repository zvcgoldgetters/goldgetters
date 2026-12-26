import type { ReactNode } from 'react';
import { cleanup, render, screen } from '@testing-library/react';
import type { Payload, ServerProps } from 'payload';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { UserRole } from '../access/roles';
import { FinanceNavLink } from './FinanceNavLink';

const mockUsePathname = vi.fn<() => string | null>();

vi.mock('next/navigation', () => ({
  usePathname: () => mockUsePathname(),
}));

vi.mock('@payloadcms/ui', () => ({
  Link: ({
    'aria-current': ariaCurrent,
    children,
    className,
    href,
  }: {
    'aria-current'?: 'page';
    children: ReactNode;
    className?: string;
    href: string;
  }) => (
    <a aria-current={ariaCurrent} className={className} href={href}>
      {children}
    </a>
  ),
}));

const payload = {
  config: { routes: { admin: '/admin' } },
} as unknown as Payload;

type NavUser = ServerProps['user'];

function renderNav(roles?: UserRole[]) {
  const user =
    roles === undefined ? undefined : ({ roles } as unknown as NavUser);

  return render(<FinanceNavLink payload={payload} user={user} />);
}

beforeEach(() => {
  mockUsePathname.mockReturnValue('/admin/collections/bookings');
});

afterEach(cleanup);

describe('FinanceNavLink', () => {
  it.each(['administrator', 'treasurer', 'member'] as const)(
    'links %s users to the finance overview',
    (role) => {
      renderNav([role]);

      const link = screen.getByRole('link', { name: 'Financiën' });
      expect(link.getAttribute('href')).toBe('/admin/finance');
      expect(link.getAttribute('aria-current')).toBeNull();
    },
  );

  it('marks the link as active with aria-current and an indicator on /admin/finance', () => {
    mockUsePathname.mockReturnValue('/admin/finance');

    renderNav(['treasurer']);

    const link = screen.getByRole('link', { name: 'Financiën' });
    expect(link.getAttribute('aria-current')).toBe('page');
    expect(link.querySelector('[aria-hidden="true"]')).not.toBeNull();
  });

  it('handles null pathname safely without marking the link active', () => {
    mockUsePathname.mockReturnValue(null);

    renderNav(['administrator']);

    const link = screen.getByRole('link', { name: 'Financiën' });
    expect(link.getAttribute('aria-current')).toBeNull();
  });

  it.each([
    ['director', ['director']],
    ['editor', ['editor']],
    ['team-manager', ['team-manager']],
    ['no roles', []],
    ['anonymous', undefined],
  ] as const)('is hidden for %s users', (_label, roles) => {
    const { container } = renderNav(roles as unknown as UserRole[]);

    expect(container.firstChild).toBeNull();
  });
});
