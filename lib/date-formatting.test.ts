import { describe, expect, it } from 'vitest';
import { formatDate, getUtcYear, normalizeDateValue } from './date-formatting';

describe('normalizeDateValue', () => {
  it('preserves strings and converts Date values to ISO strings', () => {
    expect(normalizeDateValue('2026-03-14')).toBe('2026-03-14');
    expect(normalizeDateValue(new Date('2026-03-14T12:00:00.000Z'))).toBe(
      '2026-03-14T12:00:00.000Z',
    );
    expect(normalizeDateValue(undefined)).toBeNull();
  });
});

describe('getUtcYear', () => {
  it('returns a year for valid dates and null for invalid or empty values', () => {
    expect(getUtcYear('2021-09-01T00:00:00.000Z')).toBe(2021);
    expect(getUtcYear('not-a-date')).toBeNull();
    expect(getUtcYear(null)).toBeNull();
  });
});

describe('formatDate', () => {
  it('formats a valid date using the supplied display options', () => {
    expect(
      formatDate('2026-03-14T12:00:00.000Z', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      }),
    ).toBe('14 mrt 2026');
    expect(formatDate('2026-03-14T12:00:00.000Z', { dateStyle: 'long' })).toBe(
      '14 maart 2026',
    );
  });

  it.each([null, '', 'not-a-date'])(
    'returns null for invalid date %s',
    (value) => {
      expect(
        formatDate(value, {
          day: 'numeric',
          month: 'short',
          year: 'numeric',
        }),
      ).toBeNull();
    },
  );
});
