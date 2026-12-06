import type { Metadata } from 'next';
import { buildPageMetadata } from '@/lib/seo';

export const metadata: Metadata = buildPageMetadata({
  title: 'Statistieken',
  path: '/statistieken',
});

export default function StatistiekenPage() {
  return (
    <section className="py-8">
      <h1 className="text-2xl font-semibold">Statistieken</h1>
      <p className="text-muted-foreground mt-2">
        Dummy content for statistieken.
      </p>
    </section>
  );
}
