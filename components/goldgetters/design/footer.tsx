import Image from 'next/image';
import Link from 'next/link';
import { Rss } from 'lucide-react';
import { nl } from '@/lib/i18n/nl';
import { cn } from '@/components/ui/utils';
import { GoldgettersContainer } from '@/components/goldgetters/layout/container';
import {
  FacebookIcon,
  GitHubIcon,
  XIcon,
} from '@/components/goldgetters/design/brand-icons';
import { textLinkVariants } from '@/components/goldgetters/design/typography';
import {
  siteSocialLinks,
  type SiteSocialLinkId,
} from '@/components/navigation/site-social-links';

const socialIcons: Record<SiteSocialLinkId, React.ComponentType> = {
  facebook: FacebookIcon,
  'x-twitter': XIcon,
  github: GitHubIcon,
};

const footerTouchTargetClassName = 'min-h-11 min-w-11';

const footerLinkClassName = cn(
  textLinkVariants({ variant: 'footer' }),
  footerTouchTargetClassName,
  'inline-flex items-center gap-1.5 rounded-sm text-sm leading-5 motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary',
  'md:[@media(pointer:fine)_and_(not_(any-pointer:coarse))]:min-h-0 md:[@media(pointer:fine)_and_(not_(any-pointer:coarse))]:min-w-0 md:[@media(pointer:fine)_and_(not_(any-pointer:coarse))]:py-1',
);

const footerBottomLinkClassName = cn(
  textLinkVariants({ variant: 'footer' }),
  footerTouchTargetClassName,
  'inline-flex items-center gap-1.5 rounded-sm px-1 text-sm tracking-[0.04em] motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary',
);

const footerSocialLinkClassName = cn(
  textLinkVariants({ variant: 'footer' }),
  footerTouchTargetClassName,
  'inline-flex items-center justify-center rounded-sm text-brand-muted motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary',
);

const footerHeadingClassName =
  'text-xs font-medium uppercase tracking-[0.06em] text-brand-muted';

export function GoldgettersFooter() {
  return (
    <footer className="border-t border-brand-border bg-brand-surface text-brand-copy">
      <GoldgettersContainer className="py-12">
        <div className="grid grid-cols-1 gap-8 sm:grid-cols-3 lg:grid-cols-12 lg:gap-10">
          <div className="flex flex-col gap-3 sm:col-span-3 lg:col-span-4">
            <Link
              href="/"
              className={cn(
                footerTouchTargetClassName,
                'inline-flex w-fit items-center gap-3 rounded-sm text-brand-ink transition-opacity duration-150 ease-state-change hover:opacity-80 motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary',
              )}
            >
              <Image
                src="/logo-goldgetters.png"
                alt=""
                width={40}
                height={40}
                className="size-10 shrink-0 object-contain"
              />
              <span className="font-display text-base font-semibold tracking-[-0.015em]">
                ZVC Goldgetters
              </span>
            </Link>
            <p className="max-w-sm text-sm leading-6 text-brand-muted">
              Zaalvoetbalclub actief sinds 2011. Volg onze wedstrijden, ontdek
              de ploeg en blijf op de hoogte van de club.
            </p>
            <ul
              aria-label="Volg ZVC Goldgetters"
              className="flex flex-wrap items-center gap-1"
            >
              {siteSocialLinks.map((social) => {
                const Icon = socialIcons[social.id];
                return (
                  <li key={social.id}>
                    <a
                      href={social.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={`${social.label} (opent in nieuw tabblad)`}
                      className={footerSocialLinkClassName}
                    >
                      <Icon />
                    </a>
                  </li>
                );
              })}
            </ul>
          </div>

          <div className="flex flex-col gap-2 md:gap-3 lg:col-span-3">
            <h2 className={footerHeadingClassName}>Competitie</h2>
            <nav aria-label="Competitie" className="flex flex-col items-start">
              <Link href="/wedstrijden" className={footerLinkClassName}>
                Wedstrijden
              </Link>
              <Link href="/statistieken" className={footerLinkClassName}>
                Statistieken
              </Link>
            </nav>
          </div>

          <div className="flex flex-col gap-2 md:gap-3 lg:col-span-3">
            <h2 className={footerHeadingClassName}>De club</h2>
            <nav aria-label="De club" className="flex flex-col items-start">
              <Link href="/nieuws" className={footerLinkClassName}>
                Nieuws
              </Link>
              <Link href="/team" className={footerLinkClassName}>
                Team
              </Link>
              <Link href="/fotos" className={footerLinkClassName}>
                Foto&apos;s
              </Link>
            </nav>
          </div>

          <div className="flex flex-col gap-2 md:gap-3 lg:col-span-2">
            <h2 className={footerHeadingClassName}>Contact</h2>
            <nav aria-label="Contact" className="flex flex-col items-start">
              <Link href="/contact" className={footerLinkClassName}>
                Contact
              </Link>
            </nav>
          </div>
        </div>
      </GoldgettersContainer>

      <div className="border-t border-brand-border">
        <GoldgettersContainer className="flex flex-col items-center justify-between gap-2 py-5 text-center sm:flex-row sm:text-left">
          <p className="text-sm tracking-[0.04em] text-brand-muted">
            &copy; {new Date().getFullYear()} ZVC Goldgetters.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2 sm:justify-end">
            <a href="/rss.xml" className={footerBottomLinkClassName}>
              <Rss aria-hidden="true" size={14} />
              RSS
            </a>
            <span className="text-sm tracking-[0.04em] text-brand-muted">
              {nl.footer.websiteBy}{' '}
              <a
                href="https://www.cotersus.be/"
                target="_blank"
                rel="noopener noreferrer sponsored nofollow"
                className={footerBottomLinkClassName}
              >
                Cotersus
              </a>
            </span>
          </div>
        </GoldgettersContainer>
      </div>
    </footer>
  );
}
