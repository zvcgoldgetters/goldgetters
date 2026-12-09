const EMPTY_ENV_VALUES = new Set(['', '""', "''", 'null', 'undefined']);
const PLACEHOLDER_SECRETS = new Set([
  'changeme',
  'secret',
  'test-secret',
  'dev-secret',
  'payload-secret',
  'your-secret-key-min-32-characters',
]);
const PLACEHOLDER_SECRET_PATTERNS = [
  'your-secret',
  'changeme',
  'placeholder',
] as const;
const MIN_PAYLOAD_SECRET_LENGTH = 32;
const TRUE_ENV_VALUES = new Set(['1', 'true', 'yes', 'on']);

const SMTP_KEYS = [
  'SMTP_HOST',
  'SMTP_USER',
  'SMTP_PASS',
  'CONTACT_EMAIL_TO',
  'CONTACT_EMAIL_FROM',
] as const;

const TURNSTILE_KEYS = [
  'NEXT_PUBLIC_TURNSTILE_SITE_KEY',
  'TURNSTILE_SECRET_KEY',
] as const;

export type EnvValidationResult = {
  valid: boolean;
  errors: string[];
  warnings: string[];
};

function readEnvValue(
  env: NodeJS.ProcessEnv,
  name: string,
): string | undefined {
  const trimmed = env[name]?.trim();
  if (!trimmed) {
    return undefined;
  }
  return EMPTY_ENV_VALUES.has(trimmed.toLowerCase()) ? undefined : trimmed;
}

function isTruthyEnv(env: NodeJS.ProcessEnv, name: string): boolean {
  const value = readEnvValue(env, name)?.toLowerCase();
  return value !== undefined && TRUE_ENV_VALUES.has(value);
}

function isValidHttpsOrigin(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function isPlaceholderSecret(secret: string): boolean {
  const lowerSecret = secret.toLowerCase();
  return (
    PLACEHOLDER_SECRETS.has(lowerSecret) ||
    PLACEHOLDER_SECRET_PATTERNS.some((pattern) => lowerSecret.includes(pattern))
  );
}

function checkSecretErrors(env: NodeJS.ProcessEnv): string[] {
  const secret = readEnvValue(env, 'PAYLOAD_SECRET');
  if (!secret) {
    return ['PAYLOAD_SECRET is required in production.'];
  }
  if (
    secret.length < MIN_PAYLOAD_SECRET_LENGTH ||
    isPlaceholderSecret(secret)
  ) {
    return [
      `PAYLOAD_SECRET must be at least ${MIN_PAYLOAD_SECRET_LENGTH} characters and not a placeholder value.`,
    ];
  }
  return [];
}

function checkAutoLoginErrors(env: NodeJS.ProcessEnv): string[] {
  return isTruthyEnv(env, 'PAYLOAD_AUTO_LOGIN_ENABLED')
    ? ['PAYLOAD_AUTO_LOGIN_ENABLED must be disabled in production.']
    : [];
}

function checkServerUrlErrors(env: NodeJS.ProcessEnv): string[] {
  const rawOrigin =
    readEnvValue(env, 'PAYLOAD_SERVER_URL') ??
    readEnvValue(env, 'NEXT_PUBLIC_SITE_URL');
  if (!rawOrigin) {
    return [
      'PAYLOAD_SERVER_URL or NEXT_PUBLIC_SITE_URL is required in production.',
    ];
  }
  return isValidHttpsOrigin(rawOrigin)
    ? []
    : [
        'PAYLOAD_SERVER_URL / NEXT_PUBLIC_SITE_URL must be a valid https:// URL.',
      ];
}

function checkDatabaseErrors(env: NodeJS.ProcessEnv): string[] {
  const databaseUri =
    readEnvValue(env, 'DATABASE_URI') ?? readEnvValue(env, 'DATABASE_URL');
  if (!databaseUri) {
    return ['DATABASE_URI or DATABASE_URL is required in production.'];
  }
  const lowerUri = databaseUri.toLowerCase();
  const requiresAuthToken =
    lowerUri.startsWith('libsql://') || lowerUri.startsWith('https://');
  if (requiresAuthToken && !readEnvValue(env, 'DATABASE_AUTH_TOKEN')) {
    return [
      'DATABASE_AUTH_TOKEN is required when using a remote libsql:// or https:// DATABASE_URI.',
    ];
  }
  return [];
}

function checkRequiredGroup(
  env: NodeJS.ProcessEnv,
  keys: readonly string[],
  groupName: string,
): string[] {
  const missing = keys.filter((key) => readEnvValue(env, key) === undefined);
  if (missing.length === keys.length) {
    return [
      `${groupName} is required in production; missing: ${missing.join(', ')}.`,
    ];
  }
  if (missing.length > 0) {
    return [
      `${groupName} is partially configured; missing: ${missing.join(', ')}.`,
    ];
  }
  return [];
}

function checkOptionalGroup(
  env: NodeJS.ProcessEnv,
  keys: readonly string[],
  groupName: string,
): { errors: string[]; warnings: string[] } {
  const presentCount = keys.filter(
    (key) => readEnvValue(env, key) !== undefined,
  ).length;
  if (presentCount === 0) {
    return {
      errors: [],
      warnings: [`${groupName} is not configured.`],
    };
  }
  if (presentCount < keys.length) {
    const missing = keys.filter((key) => readEnvValue(env, key) === undefined);
    return {
      errors: [
        `${groupName} is partially configured; missing: ${missing.join(', ')}.`,
      ],
      warnings: [],
    };
  }
  return { errors: [], warnings: [] };
}

export function validateProductionEnv(
  env: NodeJS.ProcessEnv = process.env,
): EnvValidationResult {
  const smtpErrors = checkRequiredGroup(env, SMTP_KEYS, 'SMTP');
  const smtpPort = readEnvValue(env, 'SMTP_PORT');
  const smtpPortErrors =
    smtpPort &&
    (!/^\d+$/.test(smtpPort) ||
      Number(smtpPort) < 1 ||
      Number(smtpPort) > 65535)
      ? ['SMTP_PORT must be a valid TCP port.']
      : [];
  const turnstileCheck = checkOptionalGroup(env, TURNSTILE_KEYS, 'Turnstile');

  const errors = [
    ...checkSecretErrors(env),
    ...checkAutoLoginErrors(env),
    ...checkServerUrlErrors(env),
    ...checkDatabaseErrors(env),
    ...smtpErrors,
    ...smtpPortErrors,
    ...turnstileCheck.errors,
  ];

  const warnings = [...turnstileCheck.warnings];

  return {
    valid: errors.length === 0,
    errors,
    warnings,
  };
}
