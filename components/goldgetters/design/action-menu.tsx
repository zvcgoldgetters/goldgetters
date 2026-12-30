'use client';

import type { ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { cn } from '@/components/ui/utils';

export function IntroWithActionRow({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
      {children}
    </div>
  );
}

export function ActionMenuRoot({
  children,
  ...props
}: React.ComponentProps<typeof DropdownMenu>) {
  return (
    <div className="relative shrink-0 self-start sm:self-center">
      <DropdownMenu {...props}>{children}</DropdownMenu>
    </div>
  );
}

export function ActionMenuTrigger({
  children,
  className,
  ...props
}: React.ComponentProps<typeof DropdownMenuTrigger>) {
  return (
    <DropdownMenuTrigger asChild className={cn('group', className)} {...props}>
      {children}
    </DropdownMenuTrigger>
  );
}

export function ActionMenuChevron() {
  return (
    <ChevronDown
      size={14}
      aria-hidden="true"
      className="transition-transform duration-150 ease-state-change group-data-[state=open]:rotate-180 motion-reduce:transition-none"
    />
  );
}

export function ActionMenuPanel({
  children,
  className,
  ...props
}: React.ComponentProps<typeof DropdownMenuContent>) {
  return (
    <DropdownMenuContent
      align="end"
      className={cn(
        'data-[state=open]:animate-none data-[state=open]:motion-surface-enter',
        className,
      )}
      {...props}
    >
      {children}
    </DropdownMenuContent>
  );
}

export function ActionMenuItem({
  children,
  className,
  ...props
}: React.ComponentProps<typeof DropdownMenuItem>) {
  return (
    <DropdownMenuItem
      asChild
      className={cn(
        'duration-150 ease-state-change motion-reduce:transition-none',
        className,
      )}
      {...props}
    >
      {children}
    </DropdownMenuItem>
  );
}

export function ActionMenuSrOnly({ children }: { children: ReactNode }) {
  return <span className="sr-only">{children}</span>;
}
