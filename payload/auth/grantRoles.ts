import crypto from 'node:crypto';
import type { AuthStrategy, Payload, PayloadRequest } from 'payload';
import { getUserGrantRoles } from '../access/roleGrants';
import { primeRequestRoles } from '../access/requestRoles';
import type { UserRole } from '../access/userRoles';

const JWT_AUTH_VERSION = 1;
const JWT_PARTS_COUNT = 3;
const SAFE_HTTP_METHODS = new Set(['GET', 'HEAD']);

type DecodedTokenPayload = {
  collection?: unknown;
  exp?: unknown;
  id?: unknown;
  sid?: unknown;
};

type DecodedTokenHeader = {
  alg?: unknown;
  authVersion?: unknown;
};

type SessionRecord = {
  id?: unknown;
  expiresAt?: unknown;
};

type AuthenticatedUserRecord = {
  [key: string]: unknown;
  id: number | string;
  sessions?: SessionRecord[] | null;
};

function parseCookieHeader(cookieHeader: string | null): Map<string, string> {
  if (!cookieHeader) {
    return new Map();
  }

  const entries = cookieHeader
    .split(';')
    .map((part): [string, string] | null => {
      const eqIndex = part.indexOf('=');
      if (eqIndex <= 0) {
        return null;
      }
      const name = part.slice(0, eqIndex).trim();
      const rawValue = part.slice(eqIndex + 1).trim();
      if (!name) {
        return null;
      }
      try {
        return [name, decodeURIComponent(rawValue)];
      } catch {
        return [name, rawValue];
      }
    })
    .filter((entry): entry is [string, string] => entry !== null);

  return new Map(entries);
}

function isSafeTopLevelNavigation(headers: Headers, method?: string): boolean {
  if (headers.get('Sec-Fetch-Mode') !== 'navigate') {
    return false;
  }
  if (headers.get('Sec-Fetch-Dest') !== 'document') {
    return false;
  }
  return !method || SAFE_HTTP_METHODS.has(method.toUpperCase());
}

function extractCookieToken(args: {
  headers: Headers;
  method?: string;
  payload: Payload;
}): string | null {
  const { headers, method, payload } = args;
  const cookies = parseCookieHeader(headers.get('Cookie'));
  const cookieToken = cookies.get(`${payload.config.cookiePrefix}-token`);
  if (!cookieToken) {
    return null;
  }

  const origin = headers.get('Origin');
  if (origin) {
    return payload.config.csrf.length === 0 ||
      payload.config.csrf.includes(origin)
      ? cookieToken
      : null;
  }

  if (payload.config.csrf.length === 0) {
    return cookieToken;
  }

  const secFetchSite = headers.get('Sec-Fetch-Site');
  if (
    secFetchSite === 'same-origin' ||
    secFetchSite === 'same-site' ||
    secFetchSite === 'none'
  ) {
    return cookieToken;
  }

  if (
    secFetchSite === 'cross-site' &&
    isSafeTopLevelNavigation(headers, method)
  ) {
    return cookieToken;
  }

  return null;
}

function extractJwtToken(args: {
  headers: Headers;
  payload: Payload;
  req?: PayloadRequest;
}): string | null {
  const { headers, payload, req } = args;
  const authHeader = headers.get('Authorization');

  const resolved = payload.config.auth.jwtOrder
    .map((strategy): string | null => {
      if (strategy === 'Bearer' && authHeader?.startsWith('Bearer ')) {
        return authHeader.slice('Bearer '.length);
      }
      if (strategy === 'JWT' && authHeader?.startsWith('JWT ')) {
        return authHeader.slice('JWT '.length);
      }
      if (strategy === 'cookie') {
        return extractCookieToken({
          headers,
          method: req?.method,
          payload,
        });
      }
      return null;
    })
    .find((token): token is string => token !== null);

  return resolved ?? null;
}

function verifyPayloadHs256Jwt(
  token: string,
  secret: string,
): { id: number | string; collection: string; sid?: string } | null {
  const parts = token.split('.');
  if (parts.length !== JWT_PARTS_COUNT) {
    return null;
  }
  const [encodedHeader, encodedPayload, encodedSignature] = parts;
  if (!encodedHeader || !encodedPayload || !encodedSignature) {
    return null;
  }

  try {
    const header = JSON.parse(
      Buffer.from(encodedHeader, 'base64url').toString('utf8'),
    ) as DecodedTokenHeader;
    const decoded = JSON.parse(
      Buffer.from(encodedPayload, 'base64url').toString('utf8'),
    ) as DecodedTokenPayload;

    if (header.alg !== 'HS256' || header.authVersion !== JWT_AUTH_VERSION) {
      return null;
    }

    const expectedSig = crypto
      .createHmac('sha256', secret)
      .update(`${encodedHeader}.${encodedPayload}`)
      .digest();
    const actualSig = Buffer.from(encodedSignature, 'base64url');

    if (
      expectedSig.length !== actualSig.length ||
      !crypto.timingSafeEqual(expectedSig, actualSig)
    ) {
      return null;
    }

    const nowSeconds = Math.floor(Date.now() / 1000);
    if (
      typeof decoded.exp !== 'number' ||
      !Number.isFinite(decoded.exp) ||
      decoded.exp <= nowSeconds
    ) {
      return null;
    }

    const { id, collection, sid } = decoded;
    if (
      typeof collection !== 'string' ||
      (typeof id !== 'number' && typeof id !== 'string') ||
      (sid !== undefined && typeof sid !== 'string')
    ) {
      return null;
    }

    return {
      id,
      collection,
      ...(sid !== undefined ? { sid } : {}),
    };
  } catch {
    return null;
  }
}

async function resolveTokenUser(args: {
  isGraphQL: boolean;
  payload: Payload;
  req?: PayloadRequest;
  token: string;
}): Promise<{ sid?: string; user: AuthenticatedUserRecord } | null> {
  const { isGraphQL, payload, req, token } = args;
  const ref = verifyPayloadHs256Jwt(token, payload.secret);
  if (!ref || ref.collection !== payload.config.admin.user) {
    return null;
  }

  const userCollection = payload.collections.users;
  const foundUser = (await payload
    .findByID({
      id: ref.id,
      collection: 'users',
      depth: isGraphQL ? 0 : userCollection.config.auth.depth,
      overrideAccess: true,
      req,
    })
    .catch(() => null)) as AuthenticatedUserRecord | null;

  if (!foundUser) {
    return null;
  }

  const sessions = Array.isArray(foundUser.sessions)
    ? (foundUser.sessions as SessionRecord[])
    : [];
  const sessionsValid =
    !userCollection.config.auth.useSessions ||
    (Boolean(ref.sid) &&
      sessions.some(
        (session) =>
          session.id === ref.sid &&
          typeof session.expiresAt === 'string' &&
          Number.isFinite(Date.parse(session.expiresAt)) &&
          Date.parse(session.expiresAt) > Date.now(),
      ));

  if (!sessionsValid) {
    return null;
  }

  return {
    ...(ref.sid !== undefined ? { sid: ref.sid } : {}),
    user: foundUser,
  };
}

async function resolveAutoLoginUser(args: {
  headers: Headers;
  isGraphQL?: boolean;
  payload: Payload;
  req?: PayloadRequest;
}): Promise<AuthenticatedUserRecord | null> {
  const { headers, isGraphQL = false, payload, req } = args;
  if (headers.get('DisableAutologin') === 'true') {
    return null;
  }

  const autoLoginConfig = payload.config.admin?.autoLogin;
  if (
    typeof autoLoginConfig !== 'object' ||
    !autoLoginConfig ||
    autoLoginConfig.prefillOnly ||
    !autoLoginConfig.email
  ) {
    return null;
  }

  const userCollection = payload.collections.users;
  const found = await payload.find({
    collection: 'users',
    depth: isGraphQL ? 0 : userCollection.config.auth.depth,
    limit: 1,
    overrideAccess: true,
    pagination: false,
    req,
    where: {
      email: { equals: autoLoginConfig.email },
    },
  });

  return (
    (found.docs[0] as unknown as AuthenticatedUserRecord | undefined) ?? null
  );
}

/**
 * Verifies Payload JWTs/cookies (including when `disableLocalStrategy` is set)
 * and resolves authoritative server-side roles from `role-grants` instead of
 * trusting role values carried in the token or user snapshot.
 *
 * Missing, conflicting or unreadable grants produce no roles, so every access
 * check fails closed. The token's `roles` field remains only as a client-side
 * display snapshot.
 */
export const grantRolesStrategy: AuthStrategy = {
  name: 'grant-roles',
  authenticate: async ({ headers, isGraphQL = false, payload, req }) => {
    const token = extractJwtToken({ headers, payload, req });
    const tokenAuth = token
      ? await resolveTokenUser({ isGraphQL, payload, req, token })
      : null;

    const authenticatedUser =
      tokenAuth?.user ??
      (await resolveAutoLoginUser({ headers, isGraphQL, payload, req }));

    if (!authenticatedUser) {
      return { user: null };
    }

    const resolvedRoles = await getUserGrantRoles({
      payload,
      req,
      userId: authenticatedUser.id,
    }).catch((): UserRole[] | null => null);
    const roles: UserRole[] = resolvedRoles ?? [];

    if (req) {
      primeRequestRoles(req, roles);
    }

    return {
      user: {
        ...authenticatedUser,
        ...(tokenAuth?.sid ? { _sid: tokenAuth.sid } : {}),
        _strategy: 'grant-roles',
        collection: payload.config.admin.user,
        roles,
      } as never,
    };
  },
};
