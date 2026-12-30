import type { Payload } from 'payload';
import { describe, expect, it, vi } from 'vitest';
import {
  parseLegacyDrupalUid,
  resolveLegacyDrupalUserRedirectPath,
} from './legacy-user-redirect';

function createMockPayload(
  sourceTargetId: string | null,
  player: { id: number; status: string } | null,
) {
  const find = vi.fn().mockResolvedValue({
    docs: sourceTargetId === null ? [] : [{ targetId: sourceTargetId }],
  });
  const findByID = vi.fn().mockResolvedValue(player);
  return {
    payload: { find, findByID } as unknown as Payload,
    find,
    findByID,
  };
}

describe('legacy Drupal user redirect resolver', () => {
  it('accepts only positive integer Drupal UIDs', () => {
    expect(parseLegacyDrupalUid('42')).toBe('42');
    expect(parseLegacyDrupalUid(' 7 ')).toBe('7');
    expect(parseLegacyDrupalUid('0')).toBeNull();
    expect(parseLegacyDrupalUid('01')).toBeNull();
    expect(parseLegacyDrupalUid('-3')).toBeNull();
    expect(parseLegacyDrupalUid('42/evil')).toBeNull();
    expect(parseLegacyDrupalUid('9007199254740992')).toBeNull();
    expect(parseLegacyDrupalUid('9'.repeat(400))).toBeNull();
    expect(parseLegacyDrupalUid('abc')).toBeNull();
    expect(parseLegacyDrupalUid('')).toBeNull();
  });

  it.each(['active', 'reserve', 'historical', 'inactive'] as const)(
    'maps a %s player UID to /team/[id] using a minimal field projection',
    async (status) => {
      const { payload, find, findByID } = createMockPayload('12', {
        id: 12,
        status,
      });

      const target = await resolveLegacyDrupalUserRedirectPath('14', payload);

      expect(target).toBe('/team/12');
      expect(find).toHaveBeenCalledWith(
        expect.objectContaining({
          collection: 'source-records',
          overrideAccess: true,
          select: { targetId: true },
        }),
      );
      expect(findByID).toHaveBeenCalledWith(
        expect.objectContaining({
          collection: 'players',
          id: 12,
          overrideAccess: true,
          select: { id: true, status: true },
        }),
      );
    },
  );

  it('returns null for missing or unmapped UIDs', async () => {
    const missingPlayer = createMockPayload('12', null);
    expect(
      await resolveLegacyDrupalUserRedirectPath('14', missingPlayer.payload),
    ).toBeNull();

    const unmapped = createMockPayload(null, null);
    expect(
      await resolveLegacyDrupalUserRedirectPath('999', unmapped.payload),
    ).toBeNull();
  });

  it('does not query Payload for invalid UIDs', async () => {
    const { payload, find, findByID } = createMockPayload('12', {
      id: 12,
      status: 'active',
    });

    expect(
      await resolveLegacyDrupalUserRedirectPath('9007199254740992', payload),
    ).toBeNull();
    expect(find).not.toHaveBeenCalled();
    expect(findByID).not.toHaveBeenCalled();
  });

  it.each(['0', '-1', '01', '9007199254740992', '9'.repeat(400)])(
    'does not query a player for unsafe target ID %s',
    async (targetId) => {
      const { payload, findByID } = createMockPayload(targetId, null);

      expect(
        await resolveLegacyDrupalUserRedirectPath('14', payload),
      ).toBeNull();
      expect(findByID).not.toHaveBeenCalled();
    },
  );
});
