const EMPTY_ENV_VALUES = new Set(['', '""', "''", 'null', 'undefined']);
const TRUE_ENV_VALUES = new Set(['1', 'true', 'yes', 'on']);

export function readEnvFrom(
  env: NodeJS.ProcessEnv,
  name: string,
): string | undefined {
  const value = env[name]?.trim();
  return value && !EMPTY_ENV_VALUES.has(value.toLowerCase())
    ? value
    : undefined;
}

export function isTruthyEnvValue(value: string | undefined): boolean {
  return value !== undefined && TRUE_ENV_VALUES.has(value.toLowerCase());
}
