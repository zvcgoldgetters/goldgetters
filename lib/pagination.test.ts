import { describe, expect, it } from 'vitest';
import { parsePositivePageParam, parseStrictPageNumber } from './pagination';

describe('parseStrictPageNumber', () => {
  it.each([
    ['1', 1],
    ['12', 12],
  ])('parses canonical page %s', (value, expected) => {
    expect(parseStrictPageNumber(value)).toBe(expected);
  });

  it.each([
    '',
    '0',
    '01',
    '-1',
    '+1',
    '1.0',
    '1e2',
    ' 2',
    '2 ',
    '9007199254740992',
  ])('rejects non-canonical page %s', (value) => {
    expect(parseStrictPageNumber(value)).toBeNull();
  });
});

describe('parsePositivePageParam', () => {
  it('uses the strict parser and falls back to page one', () => {
    expect(parsePositivePageParam('3')).toBe(3);
    expect(parsePositivePageParam('01')).toBe(1);
    expect(parsePositivePageParam(['2'])).toBe(1);
    expect(parsePositivePageParam(undefined)).toBe(1);
  });
});
