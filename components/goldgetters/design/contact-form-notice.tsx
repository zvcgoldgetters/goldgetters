import type { ReactNode } from 'react';
import { ShieldCheck } from 'lucide-react';
import { Alert, AlertDescription } from '@/components/ui/alert';

export function ContactFormNotice({ children }: { children: ReactNode }) {
  return (
    <Alert className="rounded-xl border-border bg-brand-surface-warm text-brand-copy [&>svg]:text-brand-gold-ink">
      <ShieldCheck aria-hidden="true" />
      <AlertDescription>{children}</AlertDescription>
    </Alert>
  );
}
