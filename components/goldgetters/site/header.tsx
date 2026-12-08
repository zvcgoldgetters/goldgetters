'use client';
import Image from 'next/image';
import Link from 'next/link';
import { Menu, MessageSquare, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { GoldgettersContainer } from '@/components/goldgetters/layout/container';
import { GoldgettersGrid } from '@/components/goldgetters/layout/grid';
import {
  HeaderMobileNav,
  HeaderMobileToggle,
  HeaderNavBar,
  HeaderNavLink,
} from '@/components/goldgetters/design/header-nav';
import { Wordmark } from '@/components/goldgetters/design/typography';
import { siteNavItems } from '@/components/navigation/site-nav-items';
import { ThemeToggle } from '@/components/theme-toggle';

export function GoldgettersHeader() {
  const items = siteNavItems;
  const hasMultipleNavItems = items.length > 1;
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    if (!mobileMenuOpen) {
      return;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMobileMenuOpen(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [mobileMenuOpen]);

  return (
    <header className="sticky top-0 z-50 w-full border-b border-brand-border bg-[image:var(--brand-header-background)] backdrop-blur-[18px]">
      <GoldgettersContainer inset="header">
        <GoldgettersGrid
          columns="trailingAuto"
          align="center"
          gap="xs"
          paddingY="md"
        >
          <Link href="/" aria-label="ZVC Goldgetters" className="shrink-0">
            <GoldgettersGrid columns="leadingAuto" align="center" gap="sm">
              <Image
                src="/logo-goldgetters.png"
                alt="Goldgetters logo"
                width={48}
                height={48}
                priority
                className="size-10 object-contain sm:size-12"
              />
              <Wordmark className="hidden min-[430px]:block">
                ZVC Goldgetters
              </Wordmark>
            </GoldgettersGrid>
          </Link>
          <GoldgettersGrid columns="trailingAuto" align="center" gap="xs">
            {hasMultipleNavItems ? (
              <HeaderMobileToggle
                aria-expanded={mobileMenuOpen}
                aria-controls="mobile-site-nav"
                aria-label={mobileMenuOpen ? 'Sluit menu' : 'Open menu'}
                onClick={() => setMobileMenuOpen((open) => !open)}
              >
                {mobileMenuOpen ? (
                  <X className="size-4" />
                ) : (
                  <Menu className="size-4" />
                )}
              </HeaderMobileToggle>
            ) : (
              <Link
                href={items[0].href}
                aria-label={items[0].label}
                className="inline-flex h-10 min-w-10 items-center justify-center rounded-full border border-brand-border bg-brand-control px-2.5 text-[0.62rem] font-semibold uppercase tracking-[0.12em] text-brand-control-foreground md:hidden"
              >
                <MessageSquare className="size-4" />
                <span className="ml-1 hidden min-[370px]:inline">
                  {items[0].label}
                </span>
              </Link>
            )}
            <HeaderNavBar>
              {items.map((item) => (
                <HeaderNavLink key={item.href} href={item.href}>
                  {item.label}
                </HeaderNavLink>
              ))}
            </HeaderNavBar>
            <ThemeToggle />
          </GoldgettersGrid>
        </GoldgettersGrid>
        {hasMultipleNavItems && mobileMenuOpen ? (
          <HeaderMobileNav>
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
    </header>
  );
}
