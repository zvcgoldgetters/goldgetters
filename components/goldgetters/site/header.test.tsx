import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { GoldgettersHeader } from './header';

type NavItem = {
  href: string;
  label: string;
};

const mocks = vi.hoisted(() => ({
  getSiteNavItems: vi.fn<() => NavItem[]>(() => [
    { href: '/contact', label: 'Contact' },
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
      { href: '/contact', label: 'Contact' },
    ]);
  });

  it('renders single-item navigation from siteNavItems', () => {
    render(<GoldgettersHeader />);

    const desktopNav = screen.getByRole('navigation', {
      name: 'Hoofdnavigatie',
    });
    expect(desktopNav.querySelectorAll('a')).toHaveLength(1);
    expect(screen.getAllByRole('link', { name: 'Contact' }).length).toBe(2);
    expect(screen.queryByRole('button', { name: 'Open menu' })).toBeNull();

    const singleItemLink = document.querySelector('a[href="/contact"]');
    const label = singleItemLink?.querySelector('span');
    expect(singleItemLink?.className).toContain('h-11');
    expect(singleItemLink?.className).toContain('min-w-11');
    expect(label?.className).toContain('min-[370px]:inline');
  });

  it('renders all enabled siteNavItems and toggles mobile menu when multiple items exist', () => {
    mocks.getSiteNavItems.mockReturnValue([
      { href: '/statistieken', label: 'Statistieken' },
      { href: '/contact', label: 'Contact' },
    ]);

    render(<GoldgettersHeader />);

    const desktopNav = screen.getByRole('navigation', {
      name: 'Hoofdnavigatie',
    });
    expect(desktopNav.querySelectorAll('a')).toHaveLength(2);
    expect(
      desktopNav.querySelector('a[href="/statistieken"]')?.textContent,
    ).toBe('Statistieken');

    const toggle = screen.getByRole('button', { name: 'Open menu' });
    expect(toggle.className).toContain('duration-150');
    expect(toggle.className).toContain('ease-state-change');
    expect(toggle.className).toContain('motion-reduce:transition-none');
    fireEvent.click(toggle);

    const mobileNav = screen.getByRole('navigation', {
      name: 'Mobiele navigatie',
    });
    expect(mobileNav.className).toContain('motion-surface-enter');
    const mobileLinks = mobileNav.querySelectorAll('a');
    expect(mobileLinks).toHaveLength(2);
    mobileLinks[0].focus();
    expect(document.activeElement).toBe(mobileLinks[0]);

    fireEvent.keyDown(mobileLinks[0], { key: 'Escape' });
    expect(
      screen.queryByRole('navigation', { name: 'Mobiele navigatie' }),
    ).toBeNull();
    expect(document.activeElement).toBe(toggle);
  });
});
