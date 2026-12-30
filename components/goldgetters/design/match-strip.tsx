import React from 'react';
import Link from 'next/link';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { cn } from '@/lib/utils';

export function MatchHeroStrip({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        'flex flex-col justify-between gap-6 rounded-[20px] border border-brand-border bg-brand-surface-warm p-6 shadow-sm lg:flex-row lg:items-center',
        className,
      )}
      {...props}
    />
  );
}

export function MatchHeroVersus({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        'flex flex-wrap items-center justify-start gap-3 lg:justify-center',
        className,
      )}
      {...props}
    />
  );
}

export function MatchFixtureCell({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        'grid min-w-[18rem] grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-3 whitespace-normal',
        className,
      )}
      {...props}
    />
  );
}

function getMatchTeamLinkLayoutClass(
  layout: 'inline' | 'side' | 'scoreboard',
  align: 'left' | 'right',
): string {
  if (layout === 'scoreboard') {
    return align === 'right'
      ? 'flex min-w-0 items-center justify-start gap-4 text-left md:flex-row-reverse md:text-right'
      : 'flex min-w-0 items-center justify-start gap-4 text-left';
  }
  if (layout === 'side') {
    return align === 'right'
      ? 'flex min-w-0 items-center justify-end gap-2 text-right'
      : 'flex min-w-0 items-center justify-start gap-2 text-left';
  }
  return 'inline-block max-w-full';
}

export function MatchTeamLink({
  href,
  align = 'left',
  layout = 'inline',
  className,
  ...props
}: React.ComponentProps<typeof Link> & {
  align?: 'left' | 'right';
  layout?: 'inline' | 'side' | 'scoreboard';
}) {
  return (
    <Link
      href={href}
      className={cn(
        'group rounded-sm text-brand-ink transition-colors duration-150 ease-state-change hover:text-brand-gold-ink motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary',
        getMatchTeamLinkLayoutClass(layout, align),
        className,
      )}
      {...props}
    />
  );
}

export function MatchTeamLinkLabel({
  isGoldgetters = false,
  truncate = false,
  className,
  children,
}: {
  isGoldgetters?: boolean;
  truncate?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <span
      className={cn(
        'min-w-0 transition-colors duration-150 ease-state-change group-hover:text-brand-gold-ink motion-reduce:transition-none',
        className,
        truncate ? 'truncate' : 'wrap-break-word whitespace-normal',
        isGoldgetters && 'text-brand-gold-ink',
      )}
    >
      {children}
    </span>
  );
}

export function MatchTeamSide({
  align = 'left',
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement> & {
  align?: 'left' | 'right';
}) {
  return (
    <div
      className={cn(
        'flex min-w-0 items-center gap-2',
        align === 'right'
          ? 'justify-end text-right'
          : 'justify-start text-left',
        className,
      )}
      {...props}
    />
  );
}

export function MatchScoreCell({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn('inline-flex items-center justify-end gap-2', className)}
      {...props}
    />
  );
}

export function MatchListLoadingPlaceholder() {
  return (
    <div aria-hidden="true" className="space-y-6">
      <Skeleton className="h-9 w-64" />
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <Skeleton className="h-64 w-full" />
        <Skeleton className="h-64 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    </div>
  );
}

export function MatchTypeSelect({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: readonly { value: string; label: string }[];
  onChange: (value: string) => void;
}) {
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger aria-label={label} className="w-full sm:w-auto">
        <SelectValue placeholder={label} />
      </SelectTrigger>
      <SelectContent position="popper">
        {options.map((option) => (
          <SelectItem key={option.value} value={option.value}>
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

export function MatchScoreboard({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        'grid grid-cols-1 items-center gap-6 md:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]',
        className,
      )}
      {...props}
    />
  );
}

export function MatchScoreboardSide({
  align = 'left',
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement> & {
  align?: 'left' | 'right';
}) {
  return (
    <div
      className={cn(
        'flex min-w-0 items-center gap-4',
        align === 'right'
          ? 'justify-start text-left md:flex-row-reverse md:text-right'
          : 'justify-start text-left',
        className,
      )}
      {...props}
    />
  );
}

export function MatchScoreboardCenter({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center gap-3 pb-1 text-center',
        className,
      )}
      {...props}
    />
  );
}

export function MatchScoreboardValue({
  className,
  ...props
}: React.HTMLAttributes<HTMLHeadingElement>) {
  return (
    <h1
      className={cn(
        'font-display text-4xl font-bold tracking-tight text-brand-ink tabular-nums md:text-5xl',
        className,
      )}
      {...props}
    />
  );
}

export function MatchScoreboardScore({
  homeScore,
  awayScore,
  ariaLabel,
  badge,
}: {
  homeScore: number;
  awayScore: number;
  ariaLabel: string;
  badge?: React.ReactNode;
}) {
  return (
    <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-x-2 gap-y-3 pb-1 text-center">
      <h1
        aria-label={ariaLabel}
        className="col-span-3 grid grid-cols-subgrid items-center font-display text-4xl font-bold tracking-tight text-brand-ink tabular-nums md:text-5xl"
      >
        <span className="text-right">{homeScore}</span>
        <span aria-hidden="true">–</span>
        <span className="text-left">{awayScore}</span>
        <span className="sr-only">
          {homeScore} – {awayScore}
        </span>
      </h1>
      {badge ? (
        <div className="col-start-2 flex justify-center">{badge}</div>
      ) : null}
    </div>
  );
}

export function MatchVenueAside({
  className,
  ...props
}: React.HTMLAttributes<HTMLElement>) {
  return <section className={cn('w-full', className)} {...props} />;
}

export function MatchTimeline({
  className,
  ...props
}: React.HTMLAttributes<HTMLOListElement>) {
  return (
    <ol
      className={cn(
        'relative ml-2 space-y-4 border-l border-brand-border pl-5',
        className,
      )}
      {...props}
    />
  );
}

export function MatchTimelineItem({
  tone = 'gold',
  className,
  children,
  ...props
}: React.LiHTMLAttributes<HTMLLIElement> & {
  tone?: 'gold' | 'neutral';
}) {
  return (
    <li className={cn('relative flex items-start gap-3', className)} {...props}>
      <span
        aria-hidden="true"
        className={cn(
          'absolute -left-[25px] top-1.5 size-2.5 rounded-full ring-4 ring-brand-surface',
          tone === 'gold' ? 'bg-brand-accent' : 'bg-brand-muted',
        )}
      />
      {children}
    </li>
  );
}

export function MatchPlayerChip({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        'flex items-center gap-2.5 rounded-lg border border-brand-border bg-brand-surface p-1.5 font-medium [&_[aria-label^="Rugnummer"]]:ml-auto',
        className,
      )}
      {...props}
    />
  );
}

export function MatchPlayerChipLink({
  href,
  className,
  ...props
}: React.ComponentProps<typeof Link>) {
  return (
    <Link
      href={href}
      className={cn(
        'flex items-center gap-2.5 rounded-lg border border-brand-border bg-brand-surface p-1.5 font-medium text-brand-ink transition-colors duration-150 ease-state-change hover:border-brand-accent/60 hover:text-brand-gold-ink motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary [&_[aria-label^="Rugnummer"]]:ml-auto',
        className,
      )}
      {...props}
    />
  );
}

export function MatchPlayerNumber({
  className,
  ...props
}: React.HTMLAttributes<HTMLSpanElement>) {
  return (
    <span
      className={cn(
        'ml-auto font-mono text-sm font-medium text-brand-gold-ink tabular-nums',
        className,
      )}
      {...props}
    />
  );
}

export function MatchTypeAvatarFrame({
  label,
  tone = 'subtle',
  children,
}: {
  label: string;
  tone?: 'gold' | 'subtle';
  children: React.ReactNode;
}) {
  return (
    <span
      title={label}
      aria-label={label}
      tabIndex={0}
      className={cn(
        'group relative inline-flex size-8 shrink-0 items-center justify-center rounded-full border border-brand-border/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-accent',
        tone === 'gold'
          ? 'bg-brand-gold-tint text-brand-gold-ink'
          : 'bg-brand-surface-subtle text-brand-muted',
      )}
    >
      {children}
      <span className="sr-only">{label}</span>
      <span
        aria-hidden="true"
        className="pointer-events-none absolute bottom-full left-0 z-20 mb-2 whitespace-nowrap rounded-md bg-brand-ink px-2 py-1 text-xs font-medium text-brand-surface opacity-0 shadow-sm transition-opacity duration-150 ease-state-change group-hover:opacity-100 group-focus-visible:opacity-100 motion-reduce:transition-none"
      >
        {label}
      </span>
    </span>
  );
}

export function MatchOutcomeBar({
  ariaLabel,
  winPct,
  drawPct,
  lossPct,
}: {
  ariaLabel: string;
  winPct: number;
  drawPct: number;
  lossPct: number;
}) {
  return (
    <svg
      role="img"
      aria-label={ariaLabel}
      viewBox="0 0 100 10"
      preserveAspectRatio="none"
      className="h-2.5 w-full min-w-40 overflow-hidden rounded-full bg-brand-surface-subtle"
    >
      {winPct > 0 ? (
        <rect
          x={0}
          y={0}
          width={winPct}
          height={10}
          className="fill-brand-success"
        />
      ) : null}
      {drawPct > 0 ? (
        <rect
          x={winPct}
          y={0}
          width={drawPct}
          height={10}
          className="fill-brand-accent"
        />
      ) : null}
      {lossPct > 0 ? (
        <rect
          x={winPct + drawPct}
          y={0}
          width={lossPct}
          height={10}
          className="fill-destructive"
        />
      ) : null}
    </svg>
  );
}

export function VisuallyHidden({ children }: { children: React.ReactNode }) {
  return <span className="sr-only">{children}</span>;
}

export function MatchMetaBar({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        'flex flex-wrap items-center justify-center gap-x-3 gap-y-2 border-t border-brand-border pt-4 text-center text-sm text-brand-muted',
        className,
      )}
      {...props}
    />
  );
}

export function MatchOutcomeLegend({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        'flex flex-wrap items-center justify-center gap-2',
        className,
      )}
      {...props}
    />
  );
}

export function MatchMetaSeparator() {
  return (
    <span aria-hidden="true" className="text-brand-muted/60">
      ·
    </span>
  );
}

export function MatchLeagueLogo({
  src,
  alt,
  title,
}: {
  src: string;
  alt: string;
  title: string;
}) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt={alt}
      title={title}
      className="h-5 w-auto object-contain"
    />
  );
}

export function MatchMetaDate({
  className,
  ...props
}: React.HTMLAttributes<HTMLSpanElement>) {
  return (
    <span
      className={cn('text-sm text-brand-muted tabular-nums', className)}
      {...props}
    />
  );
}

export function MatchMetaVenueLink({
  className,
  ...props
}: React.AnchorHTMLAttributes<HTMLAnchorElement>) {
  return (
    <a
      className={cn(
        'inline-flex items-center gap-1 text-sm text-brand-muted transition-colors duration-150 ease-state-change hover:text-brand-ink hover:underline motion-reduce:transition-none',
        className,
      )}
      {...props}
    />
  );
}

export function MatchCenteredTimeline({
  leftLabel,
  rightLabel,
  leftIcon,
  rightIcon,
  leftHref,
  rightHref,
  className,
  children,
  ...props
}: React.HTMLAttributes<HTMLDivElement> & {
  leftLabel: string;
  rightLabel: string;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
  leftHref?: string | null;
  rightHref?: string | null;
}) {
  const leftContent = leftHref ? (
    <MatchTeamLink
      href={leftHref}
      layout="side"
      align="left"
      title={leftLabel}
      className="text-brand-muted hover:text-brand-gold-ink"
    >
      {leftIcon ? <span className="shrink-0">{leftIcon}</span> : null}
      <MatchTeamLinkLabel truncate>{leftLabel}</MatchTeamLinkLabel>
    </MatchTeamLink>
  ) : (
    <div className="flex min-w-0 items-center justify-start gap-2">
      {leftIcon ? <span className="shrink-0">{leftIcon}</span> : null}
      <span className="truncate text-left" title={leftLabel}>
        {leftLabel}
      </span>
    </div>
  );

  const rightContent = rightHref ? (
    <MatchTeamLink
      href={rightHref}
      layout="side"
      align="right"
      title={rightLabel}
      className="text-brand-muted hover:text-brand-gold-ink"
    >
      <MatchTeamLinkLabel truncate>{rightLabel}</MatchTeamLinkLabel>
      {rightIcon ? <span className="shrink-0">{rightIcon}</span> : null}
    </MatchTeamLink>
  ) : (
    <div className="flex min-w-0 items-center justify-end gap-2">
      <span className="truncate text-right" title={rightLabel}>
        {rightLabel}
      </span>
      {rightIcon ? <span className="shrink-0">{rightIcon}</span> : null}
    </div>
  );

  return (
    <div className={cn('space-y-3', className)} {...props}>
      <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 border-b border-brand-border pb-2 text-sm font-medium text-brand-muted">
        {leftContent}
        <span aria-hidden="true" className="w-9" />
        {rightContent}
      </div>
      <ol className="relative space-y-2.5 before:absolute before:inset-y-0 before:left-1/2 before:w-px before:-translate-x-1/2 before:bg-brand-border">
        {children}
      </ol>
    </div>
  );
}

export function MatchCenteredTimelineRow({
  side,
  minute,
  runningScore,
  avatar,
  label,
  labelHref,
  sublabel,
  sublabelHref,
  cardTone,
  className,
  ...props
}: React.LiHTMLAttributes<HTMLLIElement> & {
  side: 'left' | 'right';
  minute: number | null;
  runningScore?: string | null;
  avatar?: React.ReactNode;
  label: string;
  labelHref?: string | null;
  sublabel?: string | null;
  sublabelHref?: string | null;
  cardTone?: 'yellow' | 'red' | null;
}) {
  const labelNode = labelHref ? (
    <Link
      href={labelHref}
      className="max-w-full truncate rounded-sm font-medium leading-tight text-brand-ink underline-offset-4 transition-colors duration-150 ease-state-change hover:text-brand-gold-ink hover:underline motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
      title={label}
    >
      {label}
    </Link>
  ) : (
    <span
      className="max-w-full truncate font-medium leading-tight text-brand-ink"
      title={label}
    >
      {label}
    </span>
  );

  const renderSublabel = () => {
    if (!sublabel) {
      return null;
    }
    if (sublabelHref) {
      return (
        <Link
          href={sublabelHref}
          className="max-w-full truncate rounded-sm text-xs leading-tight text-brand-copy/80 underline-offset-4 transition-colors duration-150 ease-state-change hover:text-brand-gold-ink hover:underline motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          title={sublabel}
        >
          {sublabel}
        </Link>
      );
    }
    return (
      <span
        className="max-w-full truncate text-xs leading-tight text-brand-copy/80"
        title={sublabel}
      >
        {sublabel}
      </span>
    );
  };
  const sublabelNode = renderSublabel();

  const pill = (
    <div
      className={cn(
        'inline-flex max-w-full items-center gap-1.5 rounded-xl border px-2 py-1 text-sm',
        side === 'left'
          ? 'flex-row-reverse border-brand-accent/35 bg-brand-surface-warm text-right'
          : 'flex-row border-brand-border bg-brand-surface text-left',
      )}
    >
      {cardTone ? <MatchCardDot tone={cardTone} /> : null}
      {runningScore ? (
        <span className="shrink-0 whitespace-nowrap rounded bg-brand-surface-subtle px-1 py-0.5 font-mono text-xs font-semibold text-brand-ink tabular-nums">
          {runningScore}
        </span>
      ) : null}
      {avatar ? <span className="shrink-0">{avatar}</span> : null}
      <div
        className={cn(
          'flex min-w-0 flex-col',
          side === 'left' ? 'items-end text-right' : 'items-start text-left',
        )}
      >
        {labelNode}
        {sublabelNode}
      </div>
    </div>
  );

  return (
    <li
      className={cn(
        'relative grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-1.5',
        className,
      )}
      {...props}
    >
      <div className="flex justify-end">{side === 'left' ? pill : null}</div>
      <span className="relative z-10 inline-flex h-6 min-w-9 items-center justify-center rounded-full border border-brand-border bg-brand-surface px-1.5 text-xs font-medium leading-none text-brand-copy/80 tabular-nums">
        {minute !== null ? (
          <span className="relative inline-flex items-center justify-center">
            <span>{minute}</span>
            <span aria-hidden="true" className="absolute left-full">
              &apos;
            </span>
          </span>
        ) : (
          '–'
        )}
      </span>
      <div className="flex justify-start">{side === 'right' ? pill : null}</div>
    </li>
  );
}

export function MatchCenteredTimelineDivider({
  label,
  className,
  ...props
}: React.LiHTMLAttributes<HTMLLIElement> & {
  label: string;
}) {
  return (
    <li
      className={cn('relative z-10 flex items-center gap-3 py-1', className)}
      {...props}
    >
      <span aria-hidden="true" className="h-px flex-1 bg-brand-border" />
      <span className="shrink-0 whitespace-nowrap rounded-full border border-brand-border bg-brand-surface px-2.5 py-0.5 text-[11px] font-semibold text-brand-ink tabular-nums">
        {label}
      </span>
      <span aria-hidden="true" className="h-px flex-1 bg-brand-border" />
    </li>
  );
}

export function MatchCardDot({ tone }: { tone: 'yellow' | 'red' }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'inline-block h-3 w-2 shrink-0 rounded-[2px]',
        tone === 'yellow' ? 'bg-ring' : 'bg-destructive',
      )}
    />
  );
}

export function MatchStatCard({
  label,
  value,
  highlight,
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement> & {
  label: string;
  value: number | string;
  highlight?: 'gold';
}) {
  return (
    <div
      className={cn(
        'flex flex-col justify-between gap-1 rounded-xl border px-3.5 py-2.5',
        highlight === 'gold'
          ? 'border-brand-accent/40 bg-brand-gold-tint'
          : 'border-brand-border bg-brand-surface',
        className,
      )}
      {...props}
    >
      <span className="text-xs leading-tight text-brand-muted">{label}</span>
      <span
        className={cn(
          'text-2xl font-bold leading-none tabular-nums',
          highlight === 'gold'
            ? 'text-brand-gold-tint-foreground'
            : 'text-brand-ink',
        )}
      >
        {value}
      </span>
    </div>
  );
}

export function MatchEmptyStateRow({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        'flex items-center gap-2 text-sm text-brand-muted',
        className,
      )}
      {...props}
    />
  );
}

export function MatchTopScorersTable({
  rows,
}: {
  rows: {
    name: string;
    href?: string | null;
    avatar: React.ReactNode;
    goals: number;
    assists: number;
    total: number;
  }[];
}) {
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead className="py-2">Speler</TableHead>
          <TableHead className="w-12 py-2 text-right tabular-nums">D</TableHead>
          <TableHead className="w-12 py-2 text-right tabular-nums">A</TableHead>
          <TableHead className="w-14 py-2 text-right tabular-nums">
            Tot
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((row) => (
          <TableRow key={row.name}>
            <TableCell className="py-2">
              <div className="flex items-center gap-2.5">
                <span className="inline-flex shrink-0 [&>*]:size-7">
                  {row.avatar}
                </span>
                {row.href ? (
                  <Link
                    href={row.href}
                    className="rounded-sm font-medium text-brand-ink underline-offset-4 transition-colors duration-150 ease-state-change hover:text-brand-gold-ink hover:underline motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                  >
                    {row.name}
                  </Link>
                ) : (
                  <span className="font-medium text-brand-ink">{row.name}</span>
                )}
              </div>
            </TableCell>
            <TableCell
              className={cn(
                'py-2 text-right font-mono tabular-nums',
                row.goals === 0 ? 'text-brand-muted' : 'text-brand-ink',
              )}
            >
              {row.goals}
            </TableCell>
            <TableCell
              className={cn(
                'py-2 text-right font-mono tabular-nums',
                row.assists === 0 ? 'text-brand-muted' : 'text-brand-ink',
              )}
            >
              {row.assists}
            </TableCell>
            <TableCell
              className={cn(
                'py-2 text-right font-mono font-semibold tabular-nums',
                row.total === 0 ? 'text-brand-muted' : 'text-brand-ink',
              )}
            >
              {row.total}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
