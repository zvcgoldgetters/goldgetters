import type { Metadata } from 'next';
import { buildPageMetadata } from '@/lib/seo';

export const metadata: Metadata = buildPageMetadata({
  title: "Foto's",
  path: '/fotos',
});

export default function FotosPage() {
  return (
    <section className="py-8">
      <h1 className="text-2xl font-semibold">Foto&apos;s</h1>
      <p className="text-muted-foreground mt-2">
        Dummy content for foto&apos;s.
      </p>
    </section>
  );
}
