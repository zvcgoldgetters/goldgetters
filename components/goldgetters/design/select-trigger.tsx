import type { ComponentProps } from 'react';
import { SelectTrigger } from '@/components/ui/select';
import { cn } from '@/lib/utils';

export function GoldgettersSelectTrigger({
  className,
  ...props
}: ComponentProps<typeof SelectTrigger>) {
  return (
    <SelectTrigger
      className={cn(
        'transition-colors duration-150 ease-state-change motion-reduce:transition-none',
        className,
      )}
      {...props}
    />
  );
}
