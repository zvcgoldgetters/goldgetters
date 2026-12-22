/** Return a non-empty trimmed string, or null when the value is absent. */
export function toNonEmptyStringOrNull(
  value: string | null | undefined,
): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

/** Return a finite number, or null when the value is absent or not finite. */
export function toFiniteNumberOrNull(
  value: number | null | undefined,
): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

type RelationValue =
  string | number | { id: string | number } | null | undefined;

/** Read a Payload relation ID from either an ID or a populated relation. */
export function extractRelationId(
  value: RelationValue,
): string | number | null {
  if (typeof value === 'string' || typeof value === 'number') {
    return value;
  }
  return value?.id ?? null;
}

/** Accept only absolute HTTP(S) URLs for public map links. */
export function toSafeHttpUrl(value: string | null | undefined): string | null {
  const trimmed = value?.trim();
  if (!trimmed) {
    return null;
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:'
      ? parsed.toString()
      : null;
  } catch {
    return null;
  }
}
