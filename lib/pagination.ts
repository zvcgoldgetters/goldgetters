/** Parse a canonical, positive page number without applying a fallback. */
export function parseStrictPageNumber(raw: string): number | null {
  if (!/^[1-9]\d*$/.test(raw)) {
    return null;
  }

  const value = Number(raw);
  return Number.isSafeInteger(value) ? value : null;
}

export function parsePositivePageParam(
  value: string | string[] | undefined,
): number {
  return typeof value === 'string' ? (parseStrictPageNumber(value) ?? 1) : 1;
}
