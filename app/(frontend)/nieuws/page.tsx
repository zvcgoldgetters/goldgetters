import type { Metadata } from 'next';
import { buildPageMetadata } from '@/lib/seo';

export const metadata: Metadata = buildPageMetadata({
  title: 'Nieuws',
  path: '/nieuws',
});

export default function NieuwsPage() {
  return (
    <section className="py-8">
      <h1 className="text-2xl font-semibold">Nieuws</h1>
      <p className="text-muted-foreground mt-2">Dummy content for nieuws.</p>
    </section>
  );
}
