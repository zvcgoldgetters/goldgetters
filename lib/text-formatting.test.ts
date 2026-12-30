import { describe, expect, it } from 'vitest';
import {
  formatPhotoCount,
  getInitials,
  getTeamInitials,
} from './text-formatting';

describe('getInitials', () => {
  it('uses the first and last names for a multi-part name', () => {
    expect(getInitials('  Ada van der Meer ')).toBe('AM');
  });

  it('handles single and empty names', () => {
    expect(getInitials('Ada')).toBe('AD');
    expect(getInitials('   ')).toBe('ZV');
  });
});

describe('team initials and photo counts', () => {
  it('handles missing, single-word and multi-word team names', () => {
    expect(getTeamInitials(null)).toBe('?');
    expect(getTeamInitials('  Aalst  ')).toBe('AA');
    expect(getTeamInitials('ZVC Goldgetters Club')).toBe('ZG');
  });

  it('uses the singular only for one photo', () => {
    expect(formatPhotoCount(1)).toBe('1 foto');
    expect(formatPhotoCount(0)).toBe("0 foto's");
    expect(formatPhotoCount(2)).toBe("2 foto's");
  });
});
