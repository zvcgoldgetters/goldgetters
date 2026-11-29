import { describe, expect, it } from 'vitest';
import {
  generateInvitationToken,
  hashInvitationToken,
  isInvitationTokenActive,
  verifyInvitationTokenHash,
} from './tokens';

const sha256HexLength = 64;
const customByteLength = 16;

describe('RSVP invitation token helpers', () => {
  it('generates URL-safe tokens paired with SHA-256 hex digests', () => {
    const first = generateInvitationToken();
    const second = generateInvitationToken(customByteLength);

    expect(first.token).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(first.tokenHash).toHaveLength(sha256HexLength);
    expect(first.tokenHash).toBe(hashInvitationToken(first.token));
    expect(second.token).not.toBe(first.token);
    expect(second.tokenHash).not.toBe(first.tokenHash);
  });

  it('verifies valid tokens and rejects tampered, empty, or malformed hashes', () => {
    const { token, tokenHash } = generateInvitationToken();

    expect(verifyInvitationTokenHash(token, tokenHash)).toBe(true);
    expect(verifyInvitationTokenHash(token, tokenHash.toUpperCase())).toBe(
      true,
    );
    expect(verifyInvitationTokenHash(`${token}x`, tokenHash)).toBe(false);
    expect(verifyInvitationTokenHash('', tokenHash)).toBe(false);
    expect(verifyInvitationTokenHash(token, '')).toBe(false);
    expect(verifyInvitationTokenHash(token, 'not-a-hex-digest')).toBe(false);
    expect(verifyInvitationTokenHash(token, `${tokenHash.slice(0, -1)}z`)).toBe(
      false,
    );
  });

  it('evaluates active, expired, revoked, and missing token metadata', () => {
    const { tokenHash } = generateInvitationToken();
    const now = new Date('2026-10-01T12:00:00.000Z');
    const past = '2026-10-01T11:59:59.000Z';
    const future = '2026-10-01T12:00:01.000Z';

    expect(isInvitationTokenActive({ tokenHash }, now)).toBe(true);
    expect(
      isInvitationTokenActive(
        { tokenExpiresAt: future, tokenHash, tokenRevokedAt: null },
        now,
      ),
    ).toBe(true);

    expect(isInvitationTokenActive({ tokenHash: null }, now)).toBe(false);
    expect(isInvitationTokenActive({ tokenHash: '   ' }, now)).toBe(false);
    expect(
      isInvitationTokenActive({ tokenExpiresAt: past, tokenHash }, now),
    ).toBe(false);
    expect(
      isInvitationTokenActive({ tokenExpiresAt: now, tokenHash }, now),
    ).toBe(false);
    expect(
      isInvitationTokenActive(
        { tokenExpiresAt: 'invalid-date', tokenHash },
        now,
      ),
    ).toBe(false);
    expect(
      isInvitationTokenActive({ tokenHash, tokenRevokedAt: past }, now),
    ).toBe(false);
    expect(
      isInvitationTokenActive({ tokenHash, tokenRevokedAt: now }, now),
    ).toBe(false);
    expect(
      isInvitationTokenActive(
        { tokenHash, tokenRevokedAt: 'invalid-date' },
        now,
      ),
    ).toBe(false);
    expect(isInvitationTokenActive({ tokenHash }, new Date('invalid'))).toBe(
      false,
    );
  });
});
