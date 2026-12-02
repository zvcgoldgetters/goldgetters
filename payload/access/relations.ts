export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function extractRelationId(value: unknown): number | string | undefined {
  if (typeof value === 'number' || typeof value === 'string') {
    return value;
  }

  if (isRecord(value)) {
    const nestedId = value.id;
    if (typeof nestedId === 'number' || typeof nestedId === 'string') {
      return nestedId;
    }
  }

  return undefined;
}
