import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { GoldgettersFooter } from '@/components/goldgetters/design/footer';

describe('GoldgettersFooter', () => {
  it('renders the 4-column Stitch footer with real routes, RSS, copyright, and Cotersus credit', () => {
    render(<GoldgettersFooter />);

    const brandLink = screen.getByRole('link', { name: 'ZVC Goldgetters' });
    expect(brandLink.getAttribute('href')).toBe('/');
    expect(brandLink.querySelector('img')?.getAttribute('alt')).toBe('');
    expect(brandLink.className).toContain('min-h-11');
    expect(brandLink.className).toContain('focus-visible:outline-2');
    expect(brandLink.className).toContain('motion-reduce:transition-none');

    ['Competitie', 'De club', 'Contact'].forEach((name) => {
      expect(screen.getByRole('heading', { name, level: 2 })).toBeTruthy();
    });

    const competitieNav = screen.getByRole('navigation', {
      name: 'Competitie',
    });
    expect(
      within(competitieNav)
        .getByRole('link', { name: 'Wedstrijden' })
        .getAttribute('href'),
    ).toBe('/wedstrijden');
    expect(
      within(competitieNav)
        .getByRole('link', { name: 'Statistieken' })
        .getAttribute('href'),
    ).toBe('/statistieken');

    const clubNav = screen.getByRole('navigation', { name: 'De club' });
    expect(
      within(clubNav)
        .getByRole('link', { name: 'Nieuws' })
        .getAttribute('href'),
    ).toBe('/nieuws');
    expect(
      within(clubNav).getByRole('link', { name: 'Team' }).getAttribute('href'),
    ).toBe('/team');
    expect(
      within(clubNav)
        .getByRole('link', { name: "Foto's" })
        .getAttribute('href'),
    ).toBe('/fotos');

    const contactNav = screen.getByRole('navigation', { name: 'Contact' });
    expect(
      within(contactNav)
        .getByRole('link', { name: 'Contact' })
        .getAttribute('href'),
    ).toBe('/contact');
    expect(within(contactNav).queryByRole('link', { name: 'RSS' })).toBeNull();

    const rssLink = screen.getByRole('link', { name: 'RSS' });
    expect(rssLink.getAttribute('href')).toBe('/rss.xml');
    expect(rssLink.closest('nav')).toBeNull();
    expect(rssLink.className).toContain('min-h-11');
    expect(rssLink.className).toContain('min-w-11');
    expect(rssLink.className).toContain('focus-visible:outline-2');
    expect(rssLink.className).toContain('motion-reduce:transition-none');
    expect(rssLink.querySelector('svg')?.getAttribute('aria-hidden')).toBe(
      'true',
    );

    expect(
      screen.getByText(/Zaalvoetbalclub actief sinds 2011\./),
    ).toBeTruthy();

    expect(
      screen.getByText(`© ${new Date().getFullYear()} ZVC Goldgetters.`),
    ).toBeTruthy();

    const creditLink = screen.getByRole('link', { name: 'Cotersus' });
    expect(creditLink.getAttribute('href')).toBe('https://www.cotersus.be/');
    expect(creditLink.getAttribute('rel')).toBe(
      'noopener noreferrer sponsored nofollow',
    );
    expect(creditLink.getAttribute('target')).toBe('_blank');
    expect(creditLink.className).toContain('min-h-11');
    expect(creditLink.className).toContain('focus-visible:outline-2');
    expect(creditLink.className).toContain('motion-reduce:transition-none');
  });

  it('renders verified official social links with safe external attributes and accessible names', () => {
    render(<GoldgettersFooter />);

    const socialList = screen.getByRole('list', {
      name: 'Volg ZVC Goldgetters',
    });
    const expectedSocialLinks = [
      {
        name: 'ZVC Goldgetters op Facebook (opent in nieuw tabblad)',
        href: 'https://www.facebook.com/Goldgetters/',
      },
      {
        name: 'ZVC Goldgetters op X (opent in nieuw tabblad)',
        href: 'https://x.com/ZVCGoldgetters',
      },
      {
        name: 'ZVC Goldgetters op GitHub (opent in nieuw tabblad)',
        href: 'https://github.com/zvcgoldgetters/goldgetters',
      },
    ];

    expect(within(socialList).getAllByRole('link')).toHaveLength(
      expectedSocialLinks.length,
    );

    expectedSocialLinks.forEach(({ name, href }) => {
      const link = within(socialList).getByRole('link', { name });
      expect(link.getAttribute('href')).toBe(href);
      expect(link.getAttribute('target')).toBe('_blank');
      expect(link.getAttribute('rel')).toBe('noopener noreferrer');
      expect(link.className).toContain('min-h-11');
      expect(link.className).toContain('min-w-11');
      expect(link.className).toContain('focus-visible:outline-2');
      expect(link.className).toContain('motion-reduce:transition-none');
      expect(link.querySelector('svg')?.getAttribute('aria-hidden')).toBe(
        'true',
      );
    });
  });

  it('keeps mobile touch targets and focus outlines on every footer link without placeholder URLs', () => {
    render(<GoldgettersFooter />);

    const links = screen.getAllByRole('link');
    links.forEach((link) => {
      const href = link.getAttribute('href') ?? '';
      expect(href).not.toBe('#');
      expect(href).not.toContain('mailto:info@goldgetters.be');
      expect(link.classList.contains('min-h-11')).toBe(true);
      expect(link.classList.contains('min-w-11')).toBe(true);
      expect(link.className).toContain('focus-visible:outline-2');
      expect(link.className).toContain('motion-reduce:transition-none');
    });

    const navLinks = screen
      .getAllByRole('navigation')
      .flatMap((nav) => within(nav).getAllByRole('link'));
    navLinks.forEach((link) => {
      const compactPointer =
        'md:[@media(pointer:fine)_and_(not_(any-pointer:coarse))]';
      expect(link.classList.contains(`${compactPointer}:min-h-0`)).toBe(true);
      expect(link.classList.contains(`${compactPointer}:min-w-0`)).toBe(true);
      expect(link.classList.contains(`${compactPointer}:py-1`)).toBe(true);
      expect(link.className).not.toContain('px-1');
    });
  });
});
