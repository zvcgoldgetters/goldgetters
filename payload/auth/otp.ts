import crypto from 'node:crypto';
import {
  getFieldsToSign,
  jwtSign,
  type Payload,
  type PayloadRequest,
} from 'payload';
import { getUserGrantRoles } from '../access/roleGrants';
import type { UserRole } from '../access/userRoles';
import { withAuthDatabase } from './sqliteRetry';

export const OTP_LENGTH = 6;
export const OTP_TTL_MS = 10 * 60 * 1000;
export const OTP_RATE_LIMIT_WINDOW_MS = 10 * 60 * 1000;
export const OTP_MAX_REQUESTS_PER_EMAIL = 3;
export const OTP_MAX_REQUESTS_PER_IP = 10;
export const OTP_MAX_VERIFY_ATTEMPTS = 5;

const OTP_DECIMAL_BASE = 10;
const MS_PER_SECOND = 1000;

type SessionEntry = {
  id: string;
  createdAt?: Date | string | null;
  expiresAt: Date | string;
};

export type OtpUserRecord = {
  id: number | string;
  email?: unknown;
  roles?: unknown;
  sessions?: SessionEntry[] | null;
};

export function normalizeAuthEmail(rawEmail: string): string {
  return rawEmail.trim().toLowerCase();
}

export function isValidAuthEmail(email: string): boolean {
  return email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

export function generateOtpCode(): string {
  return crypto
    .randomInt(0, OTP_DECIMAL_BASE ** OTP_LENGTH)
    .toString()
    .padStart(OTP_LENGTH, '0');
}

export function hashOtpCode(
  email: string,
  code: string,
  secret: string,
): string {
  return crypto
    .createHmac('sha256', secret)
    .update(`${normalizeAuthEmail(email)}:${code.trim()}`)
    .digest('hex');
}

export function timingSafeHexEqual(leftHex: string, rightHex: string): boolean {
  if (leftHex.length !== rightHex.length || leftHex.length === 0) {
    return false;
  }
  return crypto.timingSafeEqual(
    Buffer.from(leftHex, 'utf8'),
    Buffer.from(rightHex, 'utf8'),
  );
}

function buildAuthCookieHeader(args: {
  payload: Payload;
  token: string;
  tokenExpirationSeconds: number;
}): string {
  const { payload, token, tokenExpirationSeconds } = args;
  const usersConfig = payload.collections.users.config;
  const cookieConfig = usersConfig.auth.cookies;
  const cookieName = `${payload.config.cookiePrefix}-token`;
  const expires = new Date(Date.now() + tokenExpirationSeconds * MS_PER_SECOND);
  const sameSite = String(cookieConfig.sameSite);

  const parts = [
    `${cookieName}=${token}`,
    'Path=/',
    `Expires=${expires.toUTCString()}`,
    `Max-Age=${tokenExpirationSeconds}`,
    'HttpOnly',
    `SameSite=${sameSite}`,
    ...(cookieConfig.domain ? [`Domain=${cookieConfig.domain}`] : []),
    ...(cookieConfig.secure || cookieConfig.sameSite === 'None'
      ? ['Secure']
      : []),
  ];

  return parts.join('; ');
}

async function findUserByEmail(
  payload: Payload,
  email: string,
): Promise<OtpUserRecord | undefined> {
  // OTP rows are matched with lower(email), so the account lookup must use the
  // same rule. Payload's equality filter is case-sensitive on SQLite, which
  // would leave legacy mixed-case addresses with a code but no session.
  const result = await withAuthDatabase(payload, (client) =>
    client.execute({
      sql: 'SELECT id FROM users WHERE lower(email) = ? LIMIT 1',
      args: [normalizeAuthEmail(email)],
    }),
  );
  const id = result.rows[0]?.id;
  if (id === undefined || id === null) {
    return undefined;
  }
  return (await payload.findByID({
    collection: 'users',
    depth: 0,
    id: id as number | string,
    overrideAccess: true,
  })) as unknown as OtpUserRecord;
}

function pruneExpiredSessions(
  sessions: readonly SessionEntry[] | null | undefined,
  now: Date,
): SessionEntry[] {
  if (!sessions?.length) {
    return [];
  }
  return sessions.filter((entry) => {
    const expiry =
      entry.expiresAt instanceof Date
        ? entry.expiresAt
        : new Date(entry.expiresAt);
    return expiry > now;
  });
}

async function attachSessionIfEnabled(args: {
  payload: Payload;
  req?: PayloadRequest;
  user: OtpUserRecord;
  now: Date;
}): Promise<string | undefined> {
  const { payload, req, user, now } = args;
  const collectionConfig = payload.collections.users.config;
  if (!collectionConfig.auth.useSessions) {
    return undefined;
  }

  const sid = crypto.randomUUID();
  const expiresAt = new Date(
    now.getTime() + collectionConfig.auth.tokenExpiration * MS_PER_SECOND,
  );
  const activeSessions = [
    ...pruneExpiredSessions(user.sessions, now),
    {
      id: sid,
      createdAt: now,
      expiresAt,
    },
  ];

  await payload.db.updateOne({
    id: user.id,
    collection: 'users',
    data: {
      sessions: activeSessions,
      updatedAt: null,
    },
    req,
    returning: false,
  });

  return sid;
}

export async function issueSessionForUser(args: {
  payload: Payload;
  req?: PayloadRequest;
  user: OtpUserRecord;
}): Promise<{
  exp: number;
  setCookie: string;
  token: string;
  user: OtpUserRecord & { roles: UserRole[] };
}> {
  const { payload, req, user } = args;
  const collectionConfig = payload.collections.users.config;
  const now = new Date();
  const sid = await attachSessionIfEnabled({ payload, req, user, now });

  const resolvedRoles = await getUserGrantRoles({
    payload,
    req,
    userId: user.id,
  });
  const roles: UserRole[] = resolvedRoles ?? [];
  const userWithRoles = {
    ...user,
    collection: 'users' as const,
    roles,
  };

  const email = typeof user.email === 'string' ? user.email : '';
  const fieldsToSign = getFieldsToSign({
    collectionConfig,
    email,
    sid,
    user: userWithRoles as unknown as NonNullable<PayloadRequest['user']>,
  });

  const { exp, token } = await jwtSign({
    fieldsToSign,
    secret: payload.secret,
    tokenExpiration: collectionConfig.auth.tokenExpiration,
  });

  const setCookie = buildAuthCookieHeader({
    payload,
    token,
    tokenExpirationSeconds: collectionConfig.auth.tokenExpiration,
  });

  return {
    exp,
    setCookie,
    token,
    user: userWithRoles,
  };
}

export type RequestOtpResult =
  { ok: true; rateLimitedIp?: false } | { ok: false; rateLimitedIp: true };

export async function requestOtpLogin(args: {
  email: string;
  ip?: string;
  now?: Date;
  payload: Payload;
  sendEmail?: boolean;
}): Promise<RequestOtpResult & { issuedCode?: string }> {
  const { email: rawEmail, ip, payload, sendEmail = true } = args;
  const now = args.now ?? new Date();
  const email = normalizeAuthEmail(rawEmail);

  if (!isValidAuthEmail(email)) {
    return { ok: true };
  }

  const windowStart = new Date(
    now.getTime() - OTP_RATE_LIMIT_WINDOW_MS,
  ).toISOString();
  const nowIso = now.toISOString();
  const expiresAt = new Date(now.getTime() + OTP_TTL_MS).toISOString();
  const retentionCutoff = new Date(
    now.getTime() - 24 * 60 * 60 * 1000,
  ).toISOString();
  const requestId = crypto.randomUUID();
  const clientIp = ip ?? 'unknown';
  const code = generateOtpCode();
  const codeHash = hashOtpCode(email, code, payload.secret);

  // libSQL executes a write batch as one transaction, including the quota
  // check, request accounting, invalidation and insertion. Every valid email
  // consumes quota, whether or not an account exists.
  const results = await withAuthDatabase(payload, (client) =>
    client.batch(
      [
        {
          sql: 'DELETE FROM auth_login_requests WHERE requested_at < ?',
          args: [windowStart],
        },
        {
          sql: 'DELETE FROM auth_otps WHERE expires_at < ?',
          args: [retentionCutoff],
        },
        {
          sql: `INSERT INTO auth_login_requests (request_key, email, client_ip, requested_at, email_allowed)
        SELECT ?, ?, ?, ?, CASE WHEN
          (SELECT count(*) FROM auth_login_requests WHERE email = ? AND requested_at >= ?) < ?
          THEN 1 ELSE 0 END
        WHERE (SELECT count(*) FROM auth_login_requests WHERE client_ip = ? AND requested_at >= ?) < ?`,
          args: [
            requestId,
            email,
            clientIp,
            nowIso,
            email,
            windowStart,
            OTP_MAX_REQUESTS_PER_EMAIL,
            clientIp,
            windowStart,
            OTP_MAX_REQUESTS_PER_IP,
          ],
        },
        {
          sql: `UPDATE auth_otps SET consumed_at = ? WHERE email = ? AND consumed_at IS NULL
        AND EXISTS (SELECT 1 FROM auth_login_requests WHERE request_key = ? AND email_allowed = 1)
        AND EXISTS (SELECT 1 FROM users WHERE lower(email) = ?)`,
          args: [nowIso, email, requestId, email],
        },
        {
          sql: `INSERT INTO auth_otps (email, code_hash, expires_at, attempts, requested_ip, created_at, updated_at)
        SELECT ?, ?, ?, 0, ?, ?, ? WHERE
        EXISTS (SELECT 1 FROM auth_login_requests WHERE request_key = ? AND email_allowed = 1)
        AND EXISTS (SELECT 1 FROM users WHERE lower(email) = ?)`,
          args: [
            email,
            codeHash,
            expiresAt,
            clientIp,
            nowIso,
            nowIso,
            requestId,
            email,
          ],
        },
      ],
      'write',
    ),
  );
  if (results[2]?.rowsAffected !== 1) {
    return { ok: false, rateLimitedIp: true };
  }
  if (results[4]?.rowsAffected !== 1) {
    return { ok: true };
  }

  const user = await findUserByEmail(payload, email);
  if (!user) {
    return { ok: true };
  }

  const targetEmail =
    typeof user.email === 'string' && user.email ? user.email : email;

  if (sendEmail) {
    try {
      await payload.sendEmail({
        to: targetEmail,
        subject: 'Your ZVC Goldgetters login code',
        text: `Your one-time ZVC Goldgetters login code is: ${code}\n\nThis code expires in 10 minutes and can only be used once. If you did not request this code, you can ignore this email.`,
        html: `<p>Your one-time ZVC Goldgetters login code is:</p><p style="font-size:24px;font-weight:700;letter-spacing:4px;">${code}</p><p>This code expires in 10 minutes and can only be used once. If you did not request this code, you can ignore this email.</p>`,
      });
    } catch (error) {
      // Delivery failures must not change the response, otherwise a failed
      // SMTP send would reveal that the address belongs to an account.
      payload.logger.error({
        err: error,
        msg: 'Failed to send passwordless login code email',
      });
    }
  }

  return { ok: true, issuedCode: code };
}

export type VerifyOtpResult =
  | {
      ok: true;
      exp: number;
      setCookie: string;
      token: string;
      user: OtpUserRecord & { roles: UserRole[] };
    }
  | { ok: false };

export async function verifyOtpLogin(args: {
  code: string;
  email: string;
  now?: Date;
  payload: Payload;
}): Promise<VerifyOtpResult> {
  const { code: rawCode, email: rawEmail, payload } = args;
  const now = args.now ?? new Date();
  const email = normalizeAuthEmail(rawEmail);
  const code = rawCode.trim();

  if (!isValidAuthEmail(email) || !/^\d{6}$/.test(code)) {
    return { ok: false };
  }

  const nowIso = now.toISOString();
  const candidateHash = hashOtpCode(email, code, payload.secret);
  // The condition and increment are evaluated by SQLite at write time. A
  // competing redemption, guess or replacement cannot reuse a stale read.
  const result = await withAuthDatabase(payload, (client) =>
    client.execute({
      sql: `UPDATE auth_otps SET
      attempts = attempts + 1,
      consumed_at = CASE WHEN code_hash = ? OR attempts + 1 >= ? THEN ? ELSE NULL END,
      updated_at = ?
      WHERE id = (SELECT id FROM auth_otps WHERE email = ? AND consumed_at IS NULL
        AND expires_at > ? AND attempts < ? ORDER BY created_at DESC, id DESC LIMIT 1)
      AND consumed_at IS NULL AND expires_at > ? AND attempts < ?
      RETURNING code_hash = ? AS verified`,
      args: [
        candidateHash,
        OTP_MAX_VERIFY_ATTEMPTS,
        nowIso,
        nowIso,
        email,
        nowIso,
        OTP_MAX_VERIFY_ATTEMPTS,
        nowIso,
        OTP_MAX_VERIFY_ATTEMPTS,
        candidateHash,
      ],
    }),
  );
  if (result.rows.length !== 1 || Number(result.rows[0]?.verified) !== 1) {
    return { ok: false };
  }

  const user = await findUserByEmail(payload, email);
  if (!user) {
    return { ok: false };
  }

  const session = await issueSessionForUser({
    payload,
    user,
  });

  return {
    ok: true,
    ...session,
  };
}
