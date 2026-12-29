'use client';

import { useState } from 'react';
import { Check, Link2 } from 'lucide-react';

const COPY_RESET_MS = 2500;

export function CopyLinkButton() {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      window.setTimeout(() => setCopied(false), COPY_RESET_MS);
    } catch {
      // Clipboard API may be blocked in restricted browser contexts.
    }
  };

  return (
    <button
      type="button"
      onClick={() => void handleCopy()}
      aria-live="polite"
      className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-brand-border bg-brand-surface px-4 py-2 text-sm text-brand-ink transition-colors duration-150 ease-state-change hover:bg-brand-surface-subtle motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
    >
      {copied ? (
        <>
          <Check size={15} aria-hidden="true" />
          Link gekopieerd
        </>
      ) : (
        <>
          <Link2 size={15} aria-hidden="true" />
          Kopieer link
        </>
      )}
    </button>
  );
}
