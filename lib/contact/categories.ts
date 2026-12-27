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

export function isValidContactEmail(value: string): boolean {
  if (/\s/.test(value)) {
    return false;
  }

  const atIndex = value.indexOf('@');
  if (atIndex <= 0 || atIndex !== value.lastIndexOf('@')) {
    return false;
  }

  const local = value.slice(0, atIndex);
  const domain = value.slice(atIndex + 1);

  if (!local || !domain || domain.startsWith('.') || domain.endsWith('.')) {
    return false;
  }

  if (domain.includes('..')) {
    return false;
  }

  const dotIndex = domain.indexOf('.');
  return dotIndex > 0 && dotIndex < domain.length - 1;
}
