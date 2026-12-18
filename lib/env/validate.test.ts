import { describe, expect, it } from 'vitest';
import { validateProductionEnv } from './validate';

function makeEnv(entries: readonly [string, string][]): NodeJS.ProcessEnv {
  return Object.fromEntries(entries) as NodeJS.ProcessEnv;
}

const VALID_PROD_ENTRIES: readonly [string, string][] = [
  ['NODE_ENV', 'production'],
  ['PAYLOAD_SECRET', 'a-very-long-production-secret-key-at-least-32-chars'],
  ['PAYLOAD_SERVER_URL', 'https://goldgetters.be'],
  ['DATABASE_URI', 'libsql://goldgetters-prod.turso.io'],
  ['DATABASE_AUTH_TOKEN', 'turso-secret-token'],
  ['SMTP_HOST', 'smtp.example.test'],
  ['SMTP_USER', 'mailer@example.test'],
  ['SMTP_PASS', 'smtp-secret-pass'],
  ['CONTACT_EMAIL_TO', 'info@goldgetters.be'],
  ['CONTACT_EMAIL_FROM', 'noreply@goldgetters.be'],
  ['NEXT_PUBLIC_TURNSTILE_SITE_KEY', 'site-key'],
  ['TURNSTILE_SECRET_KEY', 'turnstile-secret'],
];

describe('validateProductionEnv', () => {
  it('accepts a complete production environment with no errors or warnings', () => {
    expect(validateProductionEnv(makeEnv(VALID_PROD_ENTRIES))).toEqual({
      valid: true,
      errors: [],
      warnings: [],
    });
  });

  it('rejects missing or weak secrets, auto-login, non-https URL, and missing remote DB token', () => {
    const result = validateProductionEnv(
      makeEnv([
        ['NODE_ENV', 'production'],
        ['PAYLOAD_SECRET', 'short'],
        ['PAYLOAD_AUTO_LOGIN_ENABLED', 'true'],
        ['PAYLOAD_SERVER_URL', 'http://goldgetters.be'],
        ['DATABASE_URI', 'libsql://goldgetters-prod.turso.io'],
      ]),
    );

    expect(result.valid).toBe(false);
    expect(result.errors).toEqual([
      'PAYLOAD_SECRET must be at least 32 characters and not a placeholder value.',
      'PAYLOAD_AUTO_LOGIN_ENABLED must be disabled in production.',
      'PAYLOAD_SERVER_URL / NEXT_PUBLIC_SITE_URL must be a valid https:// URL.',
      'DATABASE_AUTH_TOKEN is required when using a remote libsql:// or https:// DATABASE_URI.',
      'SMTP is required in production; missing: SMTP_HOST, SMTP_USER, SMTP_PASS, CONTACT_EMAIL_TO, CONTACT_EMAIL_FROM.',
    ]);
    expect(result.warnings).toEqual(['Turnstile is not configured.']);
  });

  it('reports missing required vars when environment is empty', () => {
    const result = validateProductionEnv(makeEnv([]));

    expect(result.valid).toBe(false);
    expect(result.errors).toEqual([
      'PAYLOAD_SECRET is required in production.',
      'PAYLOAD_SERVER_URL or NEXT_PUBLIC_SITE_URL is required in production.',
      'DATABASE_URI or DATABASE_URL is required in production.',
      'SMTP is required in production; missing: SMTP_HOST, SMTP_USER, SMTP_PASS, CONTACT_EMAIL_TO, CONTACT_EMAIL_FROM.',
    ]);
    expect(result.warnings).toEqual(['Turnstile is not configured.']);
  });

  it('flags partially configured SMTP or Turnstile without leaking values', () => {
    const result = validateProductionEnv(
      makeEnv([
        ...VALID_PROD_ENTRIES,
        ['SMTP_PASS', '""'],
        ['TURNSTILE_SECRET_KEY', ''],
      ]),
    );

    expect(result.valid).toBe(false);
    expect(result.errors).toEqual([
      'SMTP is partially configured; missing: SMTP_PASS.',
      'Turnstile is partially configured; missing: TURNSTILE_SECRET_KEY.',
    ]);
    expect(JSON.stringify(result)).not.toContain('smtp-secret-pass');
    expect(JSON.stringify(result)).not.toContain('turso-secret-token');
  });

  it('rejects .env.example placeholder PAYLOAD_SECRET and placeholder patterns', () => {
    const placeholders = [
      'your-secret-key-min-32-characters',
      'YOUR-SECRET-VALUE-MIN-32-CHARACTERS',
      'some-changeme-secret-at-least-32-chars',
      'my-placeholder-secret-at-least-32-chars',
    ];

    placeholders.forEach((candidate) => {
      const result = validateProductionEnv(
        makeEnv([
          ...VALID_PROD_ENTRIES.filter(([key]) => key !== 'PAYLOAD_SECRET'),
          ['PAYLOAD_SECRET', candidate],
        ]),
      );
      expect(result.valid).toBe(false);
      expect(result.errors).toEqual([
        'PAYLOAD_SECRET must be at least 32 characters and not a placeholder value.',
      ]);
    });
  });
});
