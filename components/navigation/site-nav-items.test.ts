import { describe, expect, it } from 'vitest';
import { siteNavItems } from './site-nav-items';

describe('siteNavItems', () => {
  it('places the news route before contact in the primary navigation', () => {
    const newsIndex = siteNavItems.findIndex((item) => item.href === '/nieuws');
    const contactIndex = siteNavItems.findIndex(
      (item) => item.href === '/contact',
    );

    expect(siteNavItems[newsIndex]).toEqual({
      href: '/nieuws',
      label: 'Nieuws',
    });
    expect(newsIndex).toBeGreaterThanOrEqual(0);
    expect(newsIndex).toBeLessThan(contactIndex);
  });
});
