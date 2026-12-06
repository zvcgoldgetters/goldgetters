import type { Metadata } from 'next';
import { buildPageMetadata } from '@/lib/seo';

export const metadata: Metadata = buildPageMetadata({
  title: 'Wedstrijden',
  path: '/wedstrijden',
});

export default function WedstrijdenPage() {
  return (
    <section className="py-8">
      <h1 className="text-2xl font-semibold">Wedstrijden</h1>
      <p className="text-muted-foreground mt-2">
        Dummy content for wedstrijden.
      </p>
    </section>
  );
}
