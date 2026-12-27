import type { ReactNode } from 'react';
import { ShieldCheck } from 'lucide-react';

export function ContactFormNotice({ children }: { children: ReactNode }) {
  return (
    <p className="flex items-start gap-2 text-sm leading-6 text-brand-muted">
      <ShieldCheck
        aria-hidden="true"
        className="mt-1 size-4 shrink-0 text-brand-gold-ink"
      />
      <span>{children}</span>
    </p>
  );
}
