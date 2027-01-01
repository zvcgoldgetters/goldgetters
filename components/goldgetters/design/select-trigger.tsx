import type { ComponentProps } from 'react';
import { SelectTrigger } from '@/components/ui/select';
import { cn } from '@/components/ui/utils';

export function GoldgettersSelectTrigger({
  className,
  ...props
}: ComponentProps<typeof SelectTrigger>) {
  return (
    <SelectTrigger
      className={cn(
        'min-h-11 w-full transition-colors duration-150 ease-state-change data-[size=default]:h-auto data-[size=sm]:h-auto motion-reduce:transition-none sm:w-auto',
        className,
      )}
      {...props}
    />
  );
}
