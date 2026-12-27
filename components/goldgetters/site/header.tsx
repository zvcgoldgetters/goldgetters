'use client';

import { useRef, useState, type KeyboardEvent } from 'react';
import { GoldgettersContainer } from '@/components/goldgetters/layout/container';
import { GoldgettersGrid } from '@/components/goldgetters/layout/grid';
import {
  HeaderBrandLink,
  HeaderDesktopNavigation,
  HeaderFrame,
  HeaderMobileNav,
  HeaderMobileToggle,
  HeaderNavLink,
  HeaderSingleItemLink,
} from '@/components/goldgetters/design/header-nav';
import { siteNavItems } from '@/components/navigation/site-nav-items';
import { ThemeToggle } from '@/components/theme-toggle';

export function GoldgettersHeader() {
  const items: readonly { href: string; label: string }[] = siteNavItems;
  const hasMultipleNavItems = items.length > 1;
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const mobileToggleRef = useRef<HTMLButtonElement>(null);

  function handleMobileEscape(event: KeyboardEvent<HTMLElement>) {
    if (event.key !== 'Escape' || event.defaultPrevented || !mobileMenuOpen) {
      return;
    }

    event.preventDefault();
    setMobileMenuOpen(false);
    mobileToggleRef.current?.focus();
  }

  return (
    <HeaderFrame>
      <GoldgettersContainer inset="header">
        <GoldgettersGrid
          columns="trailingAuto"
          align="center"
          gap="xs"
          paddingY="md"
        >
          <HeaderBrandLink />
          <GoldgettersGrid columns="trailingAuto" align="center" gap="xs">
            {hasMultipleNavItems ? (
              <HeaderMobileToggle
                ref={mobileToggleRef}
                onKeyDown={handleMobileEscape}
                open={mobileMenuOpen}
                aria-expanded={mobileMenuOpen}
                aria-controls="mobile-site-nav"
                aria-label={mobileMenuOpen ? 'Sluit menu' : 'Open menu'}
                onClick={() => setMobileMenuOpen((open) => !open)}
              />
            ) : (
              <HeaderSingleItemLink {...items[0]} />
            )}
            <HeaderDesktopNavigation items={items} />
            <ThemeToggle />
          </GoldgettersGrid>
        </GoldgettersGrid>
        {hasMultipleNavItems && mobileMenuOpen ? (
          <HeaderMobileNav onKeyDown={handleMobileEscape}>
            {items.map((item) => (
              <HeaderNavLink
                key={item.href}
                href={item.href}
                onClick={() => setMobileMenuOpen(false)}
              >
                {item.label}
              </HeaderNavLink>
            ))}
          </HeaderMobileNav>
        ) : null}
      </GoldgettersContainer>
    </HeaderFrame>
  );
}
