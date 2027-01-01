import type { ComponentProps } from 'react';
import { Button } from '@/components/ui/button';
import { cn } from '@/components/ui/utils';

type ButtonTone = 'primary' | 'secondary' | 'icon' | 'photo';

type GoldgettersButtonProps = Omit<ComponentProps<typeof Button>, 'variant'> & {
  tone?: ButtonTone;
};

export function GoldgettersButton({
  className,
  tone = 'primary',
  size,
  ...props
}: GoldgettersButtonProps) {
  return (
    <Button
      variant={tone === 'primary' ? 'default' : 'outline'}
      size={size ?? (tone === 'icon' ? 'icon-lg' : 'lg')}
      className={cn(
        'h-auto min-h-11 transition-[color,background-color,border-color,opacity] duration-150 ease-state-change motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-50',
        tone === 'primary' &&
          'bg-brand-accent text-brand-accent-foreground hover:bg-brand-accent/90',
        tone === 'secondary' &&
          'bg-background text-foreground hover:bg-muted hover:text-foreground',
        tone === 'icon' && 'size-11 p-0',
        tone === 'photo' &&
          'group block h-auto w-full cursor-pointer overflow-hidden p-0 text-left',
        className,
      )}
      {...props}
    />
  );
}
