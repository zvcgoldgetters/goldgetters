/** Convert Payload's supported date representations into an ISO string. */
export function normalizeDateValue(value: unknown): string | null {
  if (typeof value === 'string') {
    return value;
  }
  if (value instanceof Date) {
    return value.toISOString();
  }
  return null;
}

/** Format a valid date in the site's Dutch-Belgian timezone and locale. */
export function formatDate(
  value: string | null,
  options: Intl.DateTimeFormatOptions,
): string | null {
  if (!value || !Number.isFinite(Date.parse(value))) {
    return null;
  }

  return new Intl.DateTimeFormat('nl-BE', {
    ...options,
    timeZone: 'Europe/Brussels',
  }).format(new Date(value));
}
