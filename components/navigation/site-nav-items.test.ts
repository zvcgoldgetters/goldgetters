import { describe, expect, it } from 'vitest';
import { siteNavItems } from './site-nav-items';

describe('siteNavItems', () => {
  it('places the photos route before contact in the primary navigation', () => {
    const photosIndex = siteNavItems.findIndex(
      (item) => item.href === '/fotos',
    );
    const contactIndex = siteNavItems.findIndex(
      (item) => item.href === '/contact',
    );

    expect(siteNavItems[photosIndex]).toEqual({
      href: '/fotos',
      label: "Foto's",
    });
    expect(photosIndex).toBeGreaterThanOrEqual(0);
    expect(photosIndex).toBeLessThan(contactIndex);
  });
});
