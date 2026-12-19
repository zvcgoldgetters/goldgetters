import React from 'react';
import { cn } from '@/lib/utils';

type PhotoTileButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement>;

export function PhotoTileButton({ className, ...props }: PhotoTileButtonProps) {
  return (
    <button
      type="button"
      className={cn(
        'group block w-full cursor-pointer overflow-hidden rounded-lg border border-brand-border bg-brand-surface-subtle text-left transition-colors duration-150 ease-out hover:border-brand-outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary',
        className,
      )}
      {...props}
    />
  );
}
