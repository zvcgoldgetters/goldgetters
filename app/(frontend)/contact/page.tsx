import type { Metadata } from 'next';
import { buildPageMetadata } from '@/features/seo/metadata';
import { GoldgettersContainer } from '@/components/goldgetters/layout/container';
import { GoldgettersGrid } from '@/components/goldgetters/layout/grid';
import { GoldgettersStage } from '@/components/goldgetters/layout/stage';
import { ContactForm } from '@/features/contact/contact-form';
import { ContactIntro } from '@/features/contact/contact-intro';

export const metadata: Metadata = buildPageMetadata({
  title: 'Contact',
  path: '/contact',
});

export default function ContactPage() {
  return (
    <GoldgettersStage variant="canvas">
      <GoldgettersContainer width="editorial" spacing="sm">
        <GoldgettersGrid columns="split" gap="xl">
          <ContactIntro />
          <ContactForm />
        </GoldgettersGrid>
      </GoldgettersContainer>
    </GoldgettersStage>
  );
}
