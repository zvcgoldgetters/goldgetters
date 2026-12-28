import {
  DEFAULT_CONTACT_CATEGORY,
  isContactCategory,
  type ContactCategory,
} from '@/lib/contact/categories';
import { isValidContactEmail } from '@/lib/contact/email-validation';

export interface ContactFormData {
  name: string;
  email: string;
  category: ContactCategory;
  subject: string;
  message: string;
  turnstileToken?: string;
}

export interface ContactValidationResult {
  data?: ContactFormData;
  error?: string;
}

function clean(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function parseCategory(value: unknown): ContactCategory | null {
  if (value === undefined || value === null) {
    return DEFAULT_CONTACT_CATEGORY;
  }
  if (typeof value !== 'string') {
    return null;
  }
  const trimmed = value.trim();
  if (trimmed === '') {
    return DEFAULT_CONTACT_CATEGORY;
  }
  return isContactCategory(trimmed) ? trimmed : null;
}

export function validateContactPayload(
  payload: unknown,
): ContactValidationResult {
  if (!payload || typeof payload !== 'object') {
    return { error: 'Ongeldige aanvraag' };
  }

  const source = payload as Record<string, unknown>;
  const category = parseCategory(source.category);

  if (!category) {
    return { error: 'Ongeldige categorie' };
  }

  const data: ContactFormData = {
    name: clean(source.name),
    email: clean(source.email),
    category,
    subject: clean(source.subject),
    message: clean(source.message),
    turnstileToken: clean(source.turnstileToken) || undefined,
  };

  if (!data.name || !data.email || !data.subject || !data.message) {
    return { error: 'Alle velden zijn verplicht' };
  }

  if (!isValidContactEmail(data.email)) {
    return { error: 'Ongeldig e-mailadres' };
  }

  return { data };
}
