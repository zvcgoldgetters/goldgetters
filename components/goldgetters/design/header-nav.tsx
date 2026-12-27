import Link from 'next/link';
import Image from 'next/image';
import { Menu, MessageSquare, X } from 'lucide-react';
import type { ComponentProps, ReactNode } from 'react';
import { GoldgettersGrid } from '@/components/goldgetters/layout/grid';
import { GoldgettersStack } from '@/components/goldgetters/layout/stack';
import {
  Wordmark,
  textLinkVariants,
} from '@/components/goldgetters/design/typography';
import {
  NavigationMenu,
  NavigationMenuItem,
  NavigationMenuLink,
  NavigationMenuList,
} from '@/components/ui/navigation-menu';

type SiteNavItem = { href: string; label: string };

export function HeaderFrame({ children }: { children: ReactNode }) {
  return (
    <header className="sticky top-0 z-50 w-full border-b border-brand-border bg-[image:var(--brand-header-background)] backdrop-blur-[18px]">
      {children}
    </header>
  );
}

export function HeaderBrandLink() {
  return (
    <Link href="/" aria-label="ZVC Goldgetters" className="shrink-0">
      <GoldgettersGrid columns="leadingAuto" align="center" gap="sm">
        <Image
          src="/logo-goldgetters.png"
          alt="Goldgetters logo"
          width={48}
          height={48}
          preload
          className="size-10 object-contain sm:size-12"
        />
        <Wordmark className="hidden min-[430px]:block">
          ZVC Goldgetters
        </Wordmark>
      </GoldgettersGrid>
    </Link>
  );
}

export function HeaderSingleItemLink({ href, label }: SiteNavItem) {
  return (
    <Link
      href={href}
      aria-label={label}
      className="inline-flex h-10 min-w-10 items-center justify-center rounded-full border border-brand-border bg-brand-control px-2.5 text-[0.62rem] font-semibold uppercase tracking-[0.12em] text-brand-control-foreground transition-colors duration-150 ease-state-change hover:border-brand-outline hover:bg-brand-hover hover:text-brand-ink motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary md:hidden"
    >
      <MessageSquare className="size-4" />
      <span className="ml-1 hidden min-[370px]:inline">{label}</span>
    </Link>
  );
}

export function HeaderDesktopNavigation({
  items,
}: {
  items: readonly SiteNavItem[];
}) {
  return (
    <NavigationMenu
      aria-label="Hoofdnavigatie"
      className="hidden md:flex"
      viewport={false}
    >
      <NavigationMenuList className="gap-1">
        {items.map((item) => (
          <NavigationMenuItem key={item.href}>
            <NavigationMenuLink asChild>
              <Link
                href={item.href}
                className="rounded-full px-3 py-2 text-sm font-medium text-brand-control-foreground transition-colors duration-150 ease-state-change hover:bg-brand-hover hover:text-brand-ink motion-reduce:transition-none"
              >
                {item.label}
              </Link>
            </NavigationMenuLink>
          </NavigationMenuItem>
        ))}
      </NavigationMenuList>
    </NavigationMenu>
  );
}

export function HeaderNavBar({ children }: { children: ReactNode }) {
  return (
    <nav
      aria-label="Hoofdnavigatie"
      className="hidden rounded-full border border-brand-border bg-brand-control px-1.5 py-1 backdrop-blur md:block"
    >
      <GoldgettersGrid flow="col" autoCols="max" gap="xs">
        {children}
      </GoldgettersGrid>
    </nav>
  );
}

export function HeaderMobileToggle(
  props: Omit<ComponentProps<'button'>, 'className' | 'type' | 'children'> & {
    open: boolean;
  },
) {
  const { open, ...buttonProps } = props;
  return (
    <button
      type="button"
      className="inline-flex h-10 min-w-10 items-center justify-center rounded-full border border-brand-border bg-brand-control px-2.5 text-brand-control-foreground transition-colors duration-150 ease-state-change hover:border-brand-outline hover:bg-brand-hover hover:text-brand-ink motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary md:hidden"
      {...buttonProps}
    >
      {open ? <X className="size-4" /> : <Menu className="size-4" />}
    </button>
  );
}

export function HeaderMobileNav({
  children,
  onKeyDown,
}: Pick<ComponentProps<'nav'>, 'children' | 'onKeyDown'>) {
  return (
    <nav
      id="mobile-site-nav"
      onKeyDown={onKeyDown}
      aria-label="Mobiele navigatie"
      className="border-t border-brand-border py-3 motion-surface-enter md:hidden"
    >
      <GoldgettersStack gap="sm">{children}</GoldgettersStack>
    </nav>
  );
}

export function HeaderNavLink(
  props: Omit<ComponentProps<typeof Link>, 'className'>,
) {
  return <Link className={textLinkVariants({ variant: 'nav' })} {...props} />;
}
