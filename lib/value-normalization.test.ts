import { describe, expect, it } from 'vitest';
import {
  extractRelationId,
  isOneOf,
  normalizeLookupId,
  toFiniteNumberOrNull,
  toNonEmptyStringOrNull,
  toSafeHttpUrl,
} from './value-normalization';

describe('shared value normalization', () => {
  it('narrows values to a supplied string set', () => {
    expect(isOneOf('active', ['active', 'reserve'])).toBe(true);
    expect(isOneOf('private', ['active', 'reserve'])).toBe(false);
    expect(isOneOf(null, ['active', 'reserve'])).toBe(false);
  });

  it('accepts positive safe integer lookup IDs and rejects invalid or unsafe IDs', () => {
    expect(normalizeLookupId(7)).toBe(7);
    expect(normalizeLookupId(' 7 ')).toBe(7);
    expect(normalizeLookupId(0)).toBeNull();
    expect(normalizeLookupId(-1)).toBeNull();
    expect(normalizeLookupId(1.5)).toBeNull();
    expect(normalizeLookupId(Number.MAX_SAFE_INTEGER + 1)).toBeNull();
    expect(normalizeLookupId('01')).toBeNull();
    expect(normalizeLookupId('9007199254740993')).toBeNull();
    expect(normalizeLookupId('not-an-id')).toBeNull();
  });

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
