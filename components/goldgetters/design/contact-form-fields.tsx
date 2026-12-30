import React from 'react';
import { CheckCircle2, AlertCircle } from 'lucide-react';
import { GoldgettersButton } from '@/components/goldgetters/design/button';
import { GoldgettersStack } from '@/components/goldgetters/layout/stack';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/components/ui/utils';

const controlFocusClasses =
  'scroll-mt-24 transition-colors duration-150 ease-out motion-reduce:transition-none focus-visible:border-ring focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring focus-visible:ring-0 aria-invalid:border-destructive aria-invalid:focus-visible:outline-destructive';

export function ContactIntroGroup({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <GoldgettersStack
      gap="lg"
      className={cn('max-w-xl', className)}
      {...props}
    />
  );
}

export function ContactRequiredMark() {
  return (
    <span aria-hidden="true" className="text-brand-gold-ink">
      *
    </span>
  );
}

export function ContactFieldLabel({
  className,
  ...props
}: React.ComponentProps<typeof FieldLabel>) {
  return (
    <FieldLabel
      className={cn('gap-1 text-sm font-medium text-brand-ink', className)}
      {...props}
    />
  );
}

export function ContactInput({
  className,
  ...props
}: React.ComponentProps<typeof Input>) {
  return (
    <Input
      className={cn(
        'h-11 rounded-[var(--radius)] border-brand-border bg-brand-surface px-3 py-2 text-base text-brand-ink shadow-none placeholder:text-brand-muted hover:border-brand-outline dark:bg-brand-surface md:text-base',
        controlFocusClasses,
        className,
      )}
      {...props}
    />
  );
}

export function ContactTextarea({
  className,
  ...props
}: React.ComponentProps<typeof Textarea>) {
  return (
    <Textarea
      className={cn(
        'min-h-36 rounded-[var(--radius)] border-brand-border bg-brand-surface px-3 py-2.5 text-base text-brand-ink shadow-none placeholder:text-brand-muted hover:border-brand-outline dark:bg-brand-surface md:text-base',
        controlFocusClasses,
        className,
      )}
      {...props}
    />
  );
}

export function ContactCategoryFieldset({
  className,
  ...props
}: React.ComponentProps<'fieldset'>) {
  return (
    <fieldset
      className={cn('m-0 flex min-w-0 flex-col gap-3 border-0 p-0', className)}
      {...props}
    />
  );
}

export function ContactCategoryLegend({
  className,
  ...props
}: React.ComponentProps<'legend'>) {
  return (
    <legend
      className={cn(
        'mb-2 text-sm leading-snug font-medium text-brand-ink',
        className,
      )}
      {...props}
    />
  );
}

export function ContactCategoryList({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('flex flex-col gap-2', className)} {...props} />;
}

interface ContactCategoryOptionProps extends Omit<
  React.ComponentProps<'input'>,
  'type'
> {
  label: string;
}

export function ContactCategoryOption({
  label,
  id,
  className,
  ...props
}: ContactCategoryOptionProps) {
  return (
    <label
      htmlFor={id}
      className={cn(
        'flex min-h-11 w-full cursor-pointer items-center gap-3 rounded-[var(--radius)] border border-brand-border bg-brand-surface px-3.5 py-2.5 text-sm leading-5 text-brand-ink transition-colors duration-150 ease-out hover:border-brand-outline hover:bg-brand-surface-warm has-[:checked]:border-primary has-[:checked]:bg-brand-surface-warm has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ring has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-50 motion-reduce:transition-none dark:has-[:checked]:border-brand-accent',
        className,
      )}
    >
      <input
        id={id}
        type="radio"
        className="size-4 shrink-0 cursor-pointer scroll-mt-24 accent-primary focus-visible:outline-none disabled:cursor-not-allowed"
        {...props}
      />
      <span>{label}</span>
    </label>
  );
}

export function ContactCategoryHint({
  className,
  ...props
}: React.HTMLAttributes<HTMLParagraphElement>) {
  return (
    <p
      aria-live="polite"
      className={cn('text-sm leading-6 text-brand-muted', className)}
      {...props}
    />
  );
}

export function ContactVerificationGroup({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('flex min-w-0 flex-col', className)} {...props} />;
}

export function ContactVerificationSlot({
  visible,
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement> & { visible: boolean }) {
  return (
    <div
      className={cn(
        'flex w-full max-w-full flex-col gap-2',
        visible && 'mt-6',
        className,
      )}
      {...props}
    />
  );
}

export function ContactVerificationWidget({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn('w-full max-w-full overflow-x-auto', className)}
      {...props}
    />
  );
}

export function ContactVerificationHeading({
  className,
  ...props
}: React.ComponentProps<'h3'>) {
  return (
    <h3
      tabIndex={-1}
      className={cn(
        'w-fit scroll-mt-24 rounded-[var(--radius)] text-sm leading-snug font-medium text-brand-ink focus:outline-solid focus:outline-2 focus:outline-offset-2 focus:outline-ring',
        className,
      )}
      {...props}
    />
  );
}

export function ContactStatusAlert({
  status,
  title,
  description,
  children,
}: {
  status: 'success' | 'error';
  title?: React.ReactNode;
  description?: React.ReactNode;
  children?: React.ReactNode;
}) {
  if (status === 'success') {
    return (
      <Alert
        role="status"
        aria-live="polite"
        className="rounded-[var(--radius)] border-brand-success/40 bg-brand-surface-subtle text-brand-ink"
      >
        <CheckCircle2 aria-hidden="true" className="text-brand-success" />
        <AlertTitle>
          {title ?? children}
          {description ? (
            <span className="mt-1 block font-normal">{description}</span>
          ) : null}
        </AlertTitle>
      </Alert>
    );
  }

  return (
    <Alert
      variant="destructive"
      role="alert"
      className="rounded-[var(--radius)] border-destructive/40 bg-brand-surface-warm text-destructive"
    >
      <AlertCircle aria-hidden="true" />
      <AlertDescription>{children ?? description}</AlertDescription>
    </Alert>
  );
}

export function ContactLiveRegion({ children }: { children: React.ReactNode }) {
  return (
    <span className="sr-only" role="status" aria-live="polite">
      {children}
    </span>
  );
}

export function ContactActionsRow({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        'flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between',
        className,
      )}
      {...props}
    />
  );
}

export function ContactSubmitButton({
  className,
  ...props
}: React.ComponentProps<typeof GoldgettersButton>) {
  return (
    <GoldgettersButton
      tone="primary"
      className={cn(
        'min-h-11 w-full shrink-0 scroll-mt-24 rounded-[var(--radius)] px-6 py-2.5 text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring aria-disabled:pointer-events-none aria-disabled:opacity-50 sm:w-auto',
        className,
      )}
      {...props}
    />
  );
}
