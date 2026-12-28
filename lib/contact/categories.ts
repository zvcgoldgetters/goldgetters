export const CONTACT_CATEGORIES = [
  'algemeen',
  'wedstrijdaanvraag',
  'website',
] as const;

export type ContactCategory = (typeof CONTACT_CATEGORIES)[number];

export const DEFAULT_CONTACT_CATEGORY: ContactCategory = 'algemeen';

export const CONTACT_CATEGORY_LABELS: Record<ContactCategory, string> = {
  algemeen: 'Algemeen',
  wedstrijdaanvraag: 'Wedstrijdaanvraag',
  website: 'Website',
};

export function isContactCategory(value: unknown): value is ContactCategory {
  return (
    typeof value === 'string' &&
    (CONTACT_CATEGORIES as readonly string[]).includes(value)
  );
}
