import { readEnvFrom, isTruthyEnvValue } from './values';

function normalizeServerOrigin(rawUrl: string | undefined): string | undefined {
  if (!rawUrl) {
    return undefined;
  }

  const candidate = /^https?:\/\//i.test(rawUrl) ? rawUrl : `https://${rawUrl}`;

  try {
    const parsed = new URL(candidate);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.origin;
    }
  } catch {
    return undefined;
  }

  return undefined;
}

export function resolveExplicitPayloadServerUrl(
  env: NodeJS.ProcessEnv = process.env,
): string {
  return (
    normalizeServerOrigin(readEnvFrom(env, 'PAYLOAD_SERVER_URL')) ??
    normalizeServerOrigin(readEnvFrom(env, 'NEXT_PUBLIC_SITE_URL')) ??
    ''
  );
}

export function resolvePayloadServerUrl(
  env: NodeJS.ProcessEnv = process.env,
): string {
  const explicitOrigin = resolveExplicitPayloadServerUrl(env);
  if (explicitOrigin) {
    return explicitOrigin;
  }

  return readEnvFrom(env, 'NODE_ENV') === 'production'
    ? 'https://goldgetters.be'
    : 'http://localhost:3000';
}

function parseOriginList(rawList: string | undefined): string[] {
  if (!rawList) {
    return [];
  }
  return rawList
    .split(',')
    .map((entry) => normalizeServerOrigin(entry.trim()))
    .filter((origin): origin is string => origin !== undefined);
}

export function resolvePayloadCsrfOrigins(
  env: NodeJS.ProcessEnv = process.env,
): string[] {
  const explicitServerUrl = resolveExplicitPayloadServerUrl(env);
  const configuredOrigins = parseOriginList(
    readEnvFrom(env, 'PAYLOAD_CSRF_ORIGINS'),
  );

  return Array.from(
    new Set([
      ...(explicitServerUrl ? [explicitServerUrl] : []),
      ...configuredOrigins,
    ]),
  );
}

export function resolveServerEnv(env: NodeJS.ProcessEnv = process.env) {
  const get = (name: string) => readEnvFrom(env, name);
  const getOrEmpty = (name: string) => get(name) ?? '';
  return {
    smtpHost: getOrEmpty('SMTP_HOST'),
    smtpPort: Number.parseInt(get('SMTP_PORT') ?? '587', 10),
    smtpUser: getOrEmpty('SMTP_USER'),
    smtpPass: getOrEmpty('SMTP_PASS'),
    contactEmailTo: getOrEmpty('CONTACT_EMAIL_TO'),
    contactEmailFrom: getOrEmpty('CONTACT_EMAIL_FROM'),
    payloadEmailFrom:
      get('PAYLOAD_EMAIL_FROM') ??
      get('CONTACT_EMAIL_FROM') ??
      get('SMTP_USER') ??
      'noreply@goldgetters.local',
    payloadEmailFromName: get('PAYLOAD_EMAIL_FROM_NAME') ?? 'Goldgetters',
    turnstileSecretKey: getOrEmpty('TURNSTILE_SECRET_KEY'),
    payloadSecret: getOrEmpty('PAYLOAD_SECRET'),
    payloadAdminEmail: getOrEmpty('PAYLOAD_ADMIN_EMAIL'),
    payloadAdminPassword: getOrEmpty('PAYLOAD_ADMIN_PASSWORD'),
    payloadAutoLoginEnabled: isTruthyEnvValue(
      get('PAYLOAD_AUTO_LOGIN_ENABLED'),
    ),
    payloadCsrfOrigins: resolvePayloadCsrfOrigins(env),
    payloadExplicitServerUrl: resolveExplicitPayloadServerUrl(env),
    payloadServerUrl: resolvePayloadServerUrl(env),
    databaseUri:
      get('DATABASE_URI') ?? get('DATABASE_URL') ?? 'file:./payload.db',
    databaseAuthToken: get('DATABASE_AUTH_TOKEN'),
  } as const;
}

export const serverEnv = resolveServerEnv();

export function isSmtpConfigured(env = serverEnv): boolean {
  return Boolean(env.smtpHost && env.smtpUser && env.smtpPass);
}
