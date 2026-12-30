import type { ComponentProps } from 'react';
import { Button } from '@/components/ui/button';
import { cn } from '@/components/ui/utils';

type ButtonTone =
  'brand' | 'primary' | 'gold' | 'control' | 'secondary' | 'icon' | 'photo';

type GoldgettersButtonProps = Omit<ComponentProps<typeof Button>, 'variant'> & {
  tone?: ButtonTone;
};

const variants = {
  brand: 'default',
  primary: 'default',
  gold: 'default',
  control: 'outline',
  secondary: 'outline',
  icon: 'outline',
  photo: 'outline',
} as const;

const styles: Partial<Record<ButtonTone, string>> = {
  brand:
    'rounded-full bg-brand-button text-brand-button-foreground [background-image:var(--brand-gradient)] [background-size:180%] shadow-brand hover:shadow-brand-hover',
  gold: 'bg-brand-accent text-brand-accent-foreground hover:bg-brand-accent/90',
  control: 'bg-background text-foreground hover:bg-muted hover:text-foreground',
  secondary:
    'bg-background text-foreground hover:bg-muted hover:text-foreground',
  icon: 'p-0',
  photo:
    'group block h-auto w-full cursor-pointer overflow-hidden p-0 text-left',
};

export function GoldgettersButton({
  className,
  tone = 'primary',
  size,
  ...props
}: GoldgettersButtonProps) {
  return (
    <Button
      variant={variants[tone]}
      size={size ?? (tone === 'icon' ? 'icon-lg' : 'lg')}
      className={cn(
        'h-auto min-h-11 transition-[color,background-color,border-color,opacity] duration-150 ease-state-change motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-50',
        tone === 'icon' && 'size-11',
        styles[tone],
        className,
      )}
      {...props}
    />
  );
}
