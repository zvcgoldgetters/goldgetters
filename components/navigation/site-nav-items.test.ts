import { describe, expect, it } from 'vitest';
import { siteNavItems } from './site-nav-items';

describe('siteNavItems', () => {
  it('places news and photos before contact in the primary navigation', () => {
    const newsIndex = siteNavItems.findIndex((item) => item.href === '/nieuws');
    const photosIndex = siteNavItems.findIndex(
      (item) => item.href === '/fotos',
    );
    const contactIndex = siteNavItems.findIndex(
      (item) => item.href === '/contact',
    );

    expect(siteNavItems[newsIndex]).toEqual({
      href: '/nieuws',
      label: 'Nieuws',
    });
    expect(siteNavItems[photosIndex]).toEqual({
      href: '/fotos',
      label: "Foto's",
    });
    expect(newsIndex).toBeGreaterThanOrEqual(0);
    expect(photosIndex).toBeGreaterThanOrEqual(0);
    expect(newsIndex).toBeLessThan(contactIndex);
    expect(photosIndex).toBeLessThan(contactIndex);
  });
});
