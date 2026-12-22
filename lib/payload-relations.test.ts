import { describe, expect, it } from 'vitest';
import { getRelationId } from './payload-relations';

describe('getRelationId', () => {
  it('handles ids and populated Payload relations', () => {
    expect(getRelationId(12)).toBe(12);
    expect(getRelationId('legacy-12')).toBe('legacy-12');
    const populatedTeam = { id: 12, name: 'Team' };
    expect(getRelationId(populatedTeam)).toBe(12);
    expect(getRelationId(null)).toBeNull();
    expect(getRelationId(undefined)).toBeNull();
  });
});
