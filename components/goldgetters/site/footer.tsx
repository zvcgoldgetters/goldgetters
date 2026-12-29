import { Rss } from 'lucide-react';
import { nl } from '@/lib/i18n/nl';
import { cn } from '@/lib/utils';
import { GoldgettersContainer } from '@/components/goldgetters/layout/container';
import { textLinkVariants } from '@/components/goldgetters/design/typography';

export function GoldgettersFooter() {
  return (
    <footer className="border-t border-brand-border bg-brand-surface text-brand-copy">
      <GoldgettersContainer className="flex flex-col items-center justify-between gap-2 py-8 text-center md:flex-row md:text-left">
        <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2 md:justify-start">
          <p className="text-sm tracking-[0.04em] text-brand-muted">
            &copy; {new Date().getFullYear()} ZVC Goldgetters.
          </p>
          <a
            href="/rss.xml"
            className={cn(
              textLinkVariants({ variant: 'footer' }),
              'inline-flex min-h-11 items-center gap-1.5 rounded-sm px-1 text-sm tracking-[0.04em] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary',
            )}
          >
            <Rss aria-hidden="true" size={14} />
            RSS
          </a>
        </div>
        <span className="text-sm tracking-[0.04em] text-brand-muted">
          {nl.footer.websiteBy}{' '}
          <a
            href="https://www.cotersus.be/"
            target="_blank"
            rel="noopener noreferrer sponsored nofollow"
            className={cn(
              textLinkVariants({ variant: 'footer' }),
              'inline-flex min-h-11 items-center rounded-sm px-1 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary',
            )}
          >
            Cotersus
          </a>
        </span>
      </GoldgettersContainer>
    </footer>
  );
}
