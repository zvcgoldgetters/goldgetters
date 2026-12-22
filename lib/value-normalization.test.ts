import { describe, expect, it } from 'vitest';
import {
  extractRelationId,
  toFiniteNumberOrNull,
  toNonEmptyStringOrNull,
  toSafeHttpUrl,
} from './value-normalization';

describe('shared value normalization', () => {
  it('trims non-empty strings and rejects blank values', () => {
    expect(toNonEmptyStringOrNull(' Team ')).toBe('Team');
    expect(toNonEmptyStringOrNull('   ')).toBeNull();
    expect(toNonEmptyStringOrNull(undefined)).toBeNull();
  });

  it('keeps only finite numeric values', () => {
    expect(toFiniteNumberOrNull(12)).toBe(12);
    expect(toFiniteNumberOrNull(Number.POSITIVE_INFINITY)).toBeNull();
    expect(toFiniteNumberOrNull(null)).toBeNull();
  });

  it('extracts IDs from direct and populated Payload relations', () => {
    expect(extractRelationId(12)).toBe(12);
    expect(extractRelationId({ id: 'team-12' })).toBe('team-12');
    expect(extractRelationId(undefined)).toBeNull();
  });

  it('accepts only absolute HTTP(S) URLs', () => {
    expect(toSafeHttpUrl(' https://example.com/venue ')).toBe(
      'https://example.com/venue',
    );
    expect(toSafeHttpUrl('javascript:alert(1)')).toBeNull();
    expect(toSafeHttpUrl('/venue')).toBeNull();
  });
});
