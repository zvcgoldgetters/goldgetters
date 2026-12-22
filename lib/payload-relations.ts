export type PayloadRelationId = string | number;

/** Extract an id from a Payload relation returned as an id or populated doc. */
export function getRelationId<T extends PayloadRelationId>(
  value: T | { id: T } | null | undefined,
): T | null {
  if (typeof value === 'string' || typeof value === 'number') {
    return value;
  }
  return value?.id ?? null;
}
