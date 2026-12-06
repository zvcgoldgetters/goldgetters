import type { Metadata } from 'next';
import { buildPageMetadata } from '@/lib/seo';

export const metadata: Metadata = buildPageMetadata({
  title: 'Ploeg',
  path: '/ploeg',
});

export default function PloegPage() {
  return (
    <section className="py-8">
      <h1 className="text-2xl font-semibold">Ploeg</h1>
      <p className="text-muted-foreground mt-2">Dummy content for ploeg.</p>
    </section>
  );
}
