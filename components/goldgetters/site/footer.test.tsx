import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { GoldgettersFooter } from './footer';

describe('GoldgettersFooter', () => {
  it('renders a quiet RSS link alongside the copyright notice and preserves the Cotersus credit', () => {
    render(<GoldgettersFooter />);

    const rssLink = screen.getByRole('link', { name: 'RSS' });
    expect(rssLink.getAttribute('href')).toBe('/rss.xml');
    expect(rssLink.className).toContain('min-h-11');
    expect(rssLink.className).toContain('focus-visible:outline-2');
    expect(rssLink.querySelector('svg')?.getAttribute('aria-hidden')).toBe(
      'true',
    );
    expect(
      screen.getByText(`© ${new Date().getFullYear()} ZVC Goldgetters.`),
    ).toBeTruthy();
    const creditLink = screen.getByRole('link', { name: 'Cotersus' });
    expect(creditLink.getAttribute('href')).toBe('https://www.cotersus.be/');
    expect(creditLink.className).toContain('min-h-11');
    expect(creditLink.className).toContain('focus-visible:outline-2');
  });
});
