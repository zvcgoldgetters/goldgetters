import React from 'react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

type GoldgettersButtonProps = Omit<
  React.ComponentProps<typeof Button>,
  'variant'
>;

const goldgettersButtonBaseClass = [
  'rounded-full',
  'bg-brand-button text-brand-button-foreground [background-image:var(--brand-gradient)] [background-position:0%_50%] [background-size:180%] hover:bg-brand-button/90 hover:[background-position:100%_50%]',
  'shadow-brand',
  'transition-[transform,background-position,box-shadow] duration-200 ease-out',
  'hover:-translate-y-px motion-reduce:transition-none motion-reduce:hover:translate-y-0 motion-reduce:hover:[background-position:0%_50%]',
  'hover:shadow-brand-hover',
  'disabled:opacity-100',
  'focus-visible:outline-none',
  'focus-visible:ring-2 focus-visible:ring-brand-accent',
  'focus-visible:ring-offset-2 focus-visible:ring-offset-background',
].join(' ');

export function GoldgettersButton({
  className,
  ...props
}: GoldgettersButtonProps) {
  return (
    <Button
      variant="default"
      className={cn(goldgettersButtonBaseClass, className)}
      {...props}
    />
  );
}
