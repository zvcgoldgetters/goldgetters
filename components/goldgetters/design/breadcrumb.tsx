import Link from 'next/link';
import type { ComponentProps } from 'react';
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from '@/components/ui/breadcrumb';
import { cn } from '@/components/ui/utils';

type GoldgettersBreadcrumbLinkProps = ComponentProps<typeof Link>;

/** Branded keyboard focus treatment for breadcrumb links. */
export function GoldgettersBreadcrumbLink({
  className,
  ...props
}: GoldgettersBreadcrumbLinkProps) {
  return (
    <Link
      {...props}
      className={cn(
        'transition-colors hover:text-foreground focus-visible:rounded-sm focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-2 focus-visible:outline-primary',
        className,
      )}
    />
  );
}

type GoldgettersBreadcrumbProps = {
  parentHref: string;
  parentLabel: string;
  currentLabel: string;
};

/** A consistent two-level trail for public detail and paginated pages. */
export function GoldgettersBreadcrumb({
  parentHref,
  parentLabel,
  currentLabel,
}: GoldgettersBreadcrumbProps) {
  return (
    <Breadcrumb aria-label="Navigatiepad" className="min-w-0 max-w-full">
      <BreadcrumbList>
        <BreadcrumbItem className="min-w-0">
          <GoldgettersBreadcrumbLink
            href={parentHref}
            className="max-w-full break-words"
          >
            {parentLabel}
          </GoldgettersBreadcrumbLink>
        </BreadcrumbItem>
        <BreadcrumbSeparator />
        <BreadcrumbItem className="min-w-0">
          <BreadcrumbPage className="min-w-0 max-w-full break-words">
            {currentLabel}
          </BreadcrumbPage>
        </BreadcrumbItem>
      </BreadcrumbList>
    </Breadcrumb>
  );
}
