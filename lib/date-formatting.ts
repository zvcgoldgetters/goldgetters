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

/** Return the UTC calendar year for a Payload date value, when valid. */
export function getUtcYear(value: string | null | undefined): number | null {
  if (!value || !Number.isFinite(Date.parse(value))) {
    return null;
  }
  return new Date(value).getUTCFullYear();
}

const MS_PER_DAY = 86_400_000;

/** Format elapsed time since a start date (or fallback year) in Dutch. */
export function formatElapsedDuration(
  {
    joinedAt,
    joinedYear,
  }: { joinedAt?: string | null; joinedYear: number | null },
  currentYear: number,
  now: Date = new Date(),
): string | null {
  if (joinedAt) {
    const joined = new Date(joinedAt);
    if (Number.isFinite(joined.getTime())) {
      const diffMs = Math.max(0, now.getTime() - joined.getTime());
      const days = Math.floor(diffMs / MS_PER_DAY);

      const rawMonths =
        now.getUTCMonth() -
        joined.getUTCMonth() -
        (now.getUTCDate() < joined.getUTCDate() ? 1 : 0);
      const years =
        now.getUTCFullYear() -
        joined.getUTCFullYear() -
        (rawMonths < 0 ? 1 : 0);
      const months = rawMonths < 0 ? rawMonths + 12 : rawMonths;

      if (years >= 1) {
        return `${years} jaar`;
      }
      if (months >= 1) {
        return `${months} ${months === 1 ? 'maand' : 'maanden'}`;
      }
      return `${days} ${days === 1 ? 'dag' : 'dagen'}`;
    }
  }

  if (joinedYear !== null) {
    const years = Math.max(0, currentYear - joinedYear);
    return `${years} jaar`;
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
