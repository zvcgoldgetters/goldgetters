import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { GoldgettersBreadcrumb } from './breadcrumb';

describe('GoldgettersBreadcrumb', () => {
  it('uses a labelled nav, ordered list, correct parent, and current page', () => {
    render(
      <GoldgettersBreadcrumb
        parentHref="/team"
        parentLabel="Team"
        currentLabel="Robin Test"
      />,
    );

    const navigation = screen.getByRole('navigation', { name: 'Navigatiepad' });
    expect(navigation.querySelector('ol')).toBeTruthy();
    expect(navigation.querySelectorAll('ol > li')).toHaveLength(3);
    expect(
      screen.getByRole('link', { name: 'Team' }).getAttribute('href'),
    ).toBe('/team');
    const currentPage = navigation.querySelector('[aria-current="page"]');
    expect(currentPage?.tagName).toBe('SPAN');
    expect(currentPage?.getAttribute('role')).toBe('link');
    expect(currentPage?.getAttribute('aria-disabled')).toBe('true');
    expect(currentPage?.textContent).toBe('Robin Test');
  });

  it('keeps the parent keyboard focusable with a visible opaque outline', () => {
    render(
      <GoldgettersBreadcrumb
        parentHref="/team"
        parentLabel="Team"
        currentLabel="Robin Test"
      />,
    );

    const link = screen.getByRole('link', { name: 'Team' });
    link.focus();
    expect(document.activeElement).toBe(link);
    expect(link.className).toContain('focus-visible:outline-2');
    expect(link.className).toContain('focus-visible:outline-solid');
    expect(link.className).toContain('focus-visible:outline-primary');
    expect(link.className).toContain('focus-visible:outline-offset-2');
  });
});
