import { ContactIntroGroup } from '@/components/goldgetters/design/contact-form-fields';
import {
  BodyText,
  DisplayTitle,
  SectionLabel,
} from '@/components/goldgetters/design/typography';
import { nl } from '@/lib/i18n/nl';

export function ContactIntro() {
  return (
    <ContactIntroGroup>
      <SectionLabel>{nl.contact.intro.label}</SectionLabel>
      <DisplayTitle asChild size="intro">
        <h1>{nl.contact.intro.title}</h1>
      </DisplayTitle>
      <BodyText>{nl.contact.intro.body}</BodyText>
    </ContactIntroGroup>
  );
}
