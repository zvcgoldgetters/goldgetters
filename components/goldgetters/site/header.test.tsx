import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { GoldgettersHeader } from './header';

type NavItem = {
  href: string;
  label: string;
};

const mocks = vi.hoisted(() => ({
  getSiteNavItems: vi.fn<() => NavItem[]>(() => [
    { href: '/contact', label: 'contact' },
  ]),
}));

vi.mock('@/components/navigation/site-nav-items', () => ({
  get siteNavItems() {
    return mocks.getSiteNavItems();
  },
}));

vi.mock('next/image', () => ({
  default: (props: { alt?: unknown; src?: unknown }) => (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      alt={typeof props.alt === 'string' ? props.alt : ''}
      src={typeof props.src === 'string' ? props.src : ''}
    />
  ),
}));

vi.mock('@/components/theme-toggle', () => ({
  ThemeToggle: () => <button type="button">Theme</button>,
}));

describe('GoldgettersHeader', () => {
  afterEach(() => {
    cleanup();
    mocks.getSiteNavItems.mockReset();
    mocks.getSiteNavItems.mockReturnValue([
      { href: '/contact', label: 'contact' },
    ]);
  });

  it('renders single-item navigation from siteNavItems', () => {
    render(<GoldgettersHeader />);

    const desktopNav = screen.getByRole('navigation', {
      name: 'Hoofdnavigatie',
    });
    expect(desktopNav.querySelectorAll('a')).toHaveLength(1);
    expect(screen.getAllByRole('link', { name: 'contact' }).length).toBe(2);
    expect(screen.queryByRole('button', { name: 'Open menu' })).toBeNull();
  });

  it('renders all enabled siteNavItems and toggles mobile menu when multiple items exist', () => {
    mocks.getSiteNavItems.mockReturnValue([
      { href: '/statistieken', label: 'statistieken' },
      { href: '/contact', label: 'contact' },
    ]);

    render(<GoldgettersHeader />);

    const desktopNav = screen.getByRole('navigation', {
      name: 'Hoofdnavigatie',
    });
    expect(desktopNav.querySelectorAll('a')).toHaveLength(2);
    expect(
      desktopNav.querySelector('a[href="/statistieken"]')?.textContent,
    ).toBe('statistieken');

    const toggle = screen.getByRole('button', { name: 'Open menu' });
    fireEvent.click(toggle);

    const mobileNav = screen.getByRole('navigation', {
      name: 'Mobiele navigatie',
    });
    expect(mobileNav.querySelectorAll('a')).toHaveLength(2);

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(
      screen.queryByRole('navigation', { name: 'Mobiele navigatie' }),
    ).toBeNull();
  });
});
