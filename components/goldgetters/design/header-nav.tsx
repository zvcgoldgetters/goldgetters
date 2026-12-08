import Link from 'next/link';
import type { ComponentProps, ReactNode } from 'react';
import { GoldgettersGrid } from '@/components/goldgetters/layout/grid';
import { GoldgettersStack } from '@/components/goldgetters/layout/stack';
import { textLinkVariants } from '@/components/goldgetters/design/typography';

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
  props: Omit<ComponentProps<'button'>, 'className' | 'type'>,
) {
  return (
    <button
      type="button"
      className="inline-flex h-10 min-w-10 items-center justify-center rounded-full border border-brand-border bg-brand-control px-2.5 text-brand-control-foreground md:hidden"
      {...props}
    />
  );
}

export function HeaderMobileNav({ children }: { children: ReactNode }) {
  return (
    <nav
      id="mobile-site-nav"
      aria-label="Mobiele navigatie"
      className="border-t border-brand-border py-3 md:hidden"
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
