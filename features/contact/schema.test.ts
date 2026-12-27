import { describe, expect, it } from 'vitest';
import { validateContactPayload } from './schema';

const NUMERIC_CATEGORY = 123;

describe('validateContactPayload', () => {
  it('trims valid fields, defaults omitted category to algemeen, and preserves turnstile token', () => {
    expect(
      validateContactPayload({
        name: ' Test User ',
        email: ' test.user@example.com ',
        subject: ' Vraag ',
        message: ' Hallo ',
        turnstileToken: ' token ',
      }),
    ).toEqual({
      data: {
        name: 'Test User',
        email: 'test.user@example.com',
        category: 'algemeen',
        subject: 'Vraag',
        message: 'Hallo',
        turnstileToken: 'token',
      },
    });
  });

  it('defaults null and blank categories to algemeen', () => {
    expect(
      validateContactPayload({
        name: 'Test User',
        email: 'test.user@example.com',
        category: null,
        subject: 'Vraag',
        message: 'Hallo',
      }),
    ).toMatchObject({ data: { category: 'algemeen' } });

    expect(
      validateContactPayload({
        name: 'Test User',
        email: 'test.user@example.com',
        category: '   ',
        subject: 'Vraag',
        message: 'Hallo',
      }),
    ).toMatchObject({ data: { category: 'algemeen' } });
  });

  it.each(['algemeen', 'wedstrijdaanvraag', 'website'] as const)(
    'accepts allowlisted category %s',
    (category) => {
      expect(
        validateContactPayload({
          name: 'Test User',
          email: 'test.user@example.com',
          category: ` ${category} `,
          subject: 'Vraag',
          message: 'Hallo',
        }),
      ).toMatchObject({ data: { category } });
    },
  );

  it.each([
    'sponsoring',
    'Algemeen',
    '__proto__',
    NUMERIC_CATEGORY,
    ['algemeen'],
    { value: 'algemeen' },
  ])('rejects non-allowlisted category %p', (category) => {
    expect(
      validateContactPayload({
        name: 'Test User',
        email: 'test.user@example.com',
        category,
        subject: 'Vraag',
        message: 'Hallo',
      }),
    ).toEqual({ error: 'Ongeldige categorie' });
  });

  it('rejects missing required fields', () => {
    expect(
      validateContactPayload({
        name: 'Test User',
        email: 'test.user@example.com',
        subject: '',
        message: 'Hallo',
      }),
    ).toEqual({ error: 'Alle velden zijn verplicht' });
  });

  it('rejects malformed email addresses', () => {
    expect(
      validateContactPayload({
        name: 'Test User',
        email: 'test.user@example',
        subject: 'Vraag',
        message: 'Hallo',
      }),
    ).toEqual({ error: 'Ongeldig e-mailadres' });
  });

  it('rejects non-object payloads', () => {
    expect(validateContactPayload(null)).toEqual({
      error: 'Ongeldige aanvraag',
    });
  });
});
