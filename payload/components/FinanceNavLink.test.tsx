import type { ReactNode } from 'react';
import { render, screen } from '@testing-library/react';
import type { Payload, ServerProps } from 'payload';
import { describe, expect, it, vi } from 'vitest';
import type { UserRole } from '../access/roles';
import { FinanceNavLink } from './FinanceNavLink';

vi.mock('@payloadcms/ui', () => ({
  Link: ({ children, href }: { children: ReactNode; href: string }) => (
    <a href={href}>{children}</a>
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

describe('FinanceNavLink', () => {
  it.each(['administrator', 'treasurer', 'member'] as const)(
    'links %s users to the finance overview',
    (role) => {
      renderNav([role]);

      const link = screen.getByRole('link', { name: 'Financiën' });
      expect(link.getAttribute('href')).toBe('/admin/finance');
    },
  );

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
