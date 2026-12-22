import { describe, expect, it } from 'vitest';
import { getInitials } from './text-formatting';

describe('getInitials', () => {
  it('uses the first and last names for a multi-part name', () => {
    expect(getInitials('  Ada van der Meer ')).toBe('AM');
  });

  it('handles single and empty names', () => {
    expect(getInitials('Ada')).toBe('AD');
    expect(getInitials('   ')).toBe('ZV');
  });
});
