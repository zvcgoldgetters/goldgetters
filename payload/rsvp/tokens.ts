import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';

const defaultTokenByteLength = 32;
const sha256HexLength = 64;
const sha256HexPattern = /^[0-9a-f]+$/i;

export type InvitationTokenMetadata = {
  tokenExpiresAt?: Date | string | null;
  tokenHash?: string | null;
  tokenRevokedAt?: Date | string | null;
};

/**
 * Computes the lowercase SHA-256 hex digest stored on `rsvp-responses.tokenHash`.
 */
export function hashInvitationToken(token: string): string {
  return createHash('sha256').update(token, 'utf8').digest('hex');
}

/**
 * Generates a cryptographically random URL-safe invitation token alongside its SHA-256 hash.
 */
export function generateInvitationToken(byteLength = defaultTokenByteLength): {
  token: string;
  tokenHash: string;
} {
  const token = randomBytes(byteLength).toString('base64url');
  return {
    token,
    tokenHash: hashInvitationToken(token),
  };
}

/**
 * Verifies a plaintext invitation token against a stored SHA-256 hex digest in constant time.
 */
export function verifyInvitationTokenHash(
  token: string,
  expectedHash: string,
): boolean {
  if (
    token.length === 0 ||
    expectedHash.length !== sha256HexLength ||
    !sha256HexPattern.test(expectedHash)
  ) {
    return false;
  }

  const candidateBytes = Buffer.from(hashInvitationToken(token), 'hex');
  const expectedBytes = Buffer.from(expectedHash.toLowerCase(), 'hex');

  if (candidateBytes.length !== expectedBytes.length) {
    return false;
  }

  return timingSafeEqual(candidateBytes, expectedBytes);
}

function parseTokenTimestamp(value: Date | string): number | null {
  if (value instanceof Date) {
    const timestamp = value.getTime();
    return Number.isNaN(timestamp) ? null : timestamp;
  }

  if (typeof value === 'string' && value.trim().length > 0) {
    const timestamp = new Date(value).getTime();
    return Number.isNaN(timestamp) ? null : timestamp;
  }

  return null;
}

/**
 * Checks whether stored invitation token metadata represents an active (non-revoked, non-expired) token.
 */
export function isInvitationTokenActive(
  metadata: InvitationTokenMetadata,
  now = new Date(),
): boolean {
  if (
    typeof metadata.tokenHash !== 'string' ||
    metadata.tokenHash.trim().length === 0
  ) {
    return false;
  }

  const nowTimestamp = now.getTime();
  if (Number.isNaN(nowTimestamp)) {
    return false;
  }

  if (
    metadata.tokenRevokedAt !== null &&
    metadata.tokenRevokedAt !== undefined
  ) {
    const revokedTimestamp = parseTokenTimestamp(metadata.tokenRevokedAt);
    if (revokedTimestamp === null || revokedTimestamp <= nowTimestamp) {
      return false;
    }
  }

  if (
    metadata.tokenExpiresAt !== null &&
    metadata.tokenExpiresAt !== undefined
  ) {
    const expiresTimestamp = parseTokenTimestamp(metadata.tokenExpiresAt);
    if (expiresTimestamp === null || expiresTimestamp <= nowTimestamp) {
      return false;
    }
  }

  return true;
}
