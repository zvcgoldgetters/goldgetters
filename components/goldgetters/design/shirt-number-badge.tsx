import { cn } from '@/components/ui/utils';

export function ShirtNumberBadge({
  number,
  className,
}: {
  number: number;
  className?: string;
}) {
  return (
    <span
      aria-label={`Rugnummer ${number}`}
      className={cn(
        'inline-flex size-9 shrink-0 items-center justify-center rounded-full bg-[#111111] dark:border dark:border-brand-accent/40',
        className,
      )}
    >
      <span className="bg-[image:var(--brand-gradient)] bg-clip-text font-mono text-sm font-bold text-transparent tabular-nums">
        {number}
      </span>
    </span>
  );
}
