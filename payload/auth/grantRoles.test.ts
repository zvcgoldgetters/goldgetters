// @vitest-environment node
import crypto from 'node:crypto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { grantRolesStrategy } from './grantRoles';

const mocks = vi.hoisted(() => ({
  getUserGrantRoles: vi.fn(),
  primeRequestRoles: vi.fn(),
}));

vi.mock('../access/roleGrants', () => ({
  getUserGrantRoles: mocks.getUserGrantRoles,
}));

vi.mock('../access/requestRoles', () => ({
  primeRequestRoles: mocks.primeRequestRoles,
}));

const SECRET = 'unit-test-secret';
const USER_ID = 7;
const FUTURE_OFFSET_SEC = 3600;
const PAST_OFFSET_SEC = 60;

function signJwt(
  payloadData: Record<string, unknown>,
  headerOverrides: Record<string, unknown> = {},
): string {
  const header = Buffer.from(
    JSON.stringify({
      alg: 'HS256',
      authVersion: 1,
      typ: 'JWT',
      ...headerOverrides,
    }),
  ).toString('base64url');
  const body = Buffer.from(JSON.stringify(payloadData)).toString('base64url');
  const sig = crypto
    .createHmac('sha256', SECRET)
    .update(`${header}.${body}`)
    .digest('base64url');
  return `${header}.${body}.${sig}`;
}

function makePayload(overrides: Record<string, unknown> = {}) {
  return {
    secret: SECRET,
    config: {
      cookiePrefix: 'payload',
      csrf: ['https://goldgetters.be'],
      admin: { user: 'users', autoLogin: false },
      auth: { jwtOrder: ['Bearer', 'JWT', 'cookie'] },
    },
    collections: {
      users: {
        config: {
          auth: { depth: 0, useSessions: true },
        },
      },
    },
    findByID: vi.fn().mockResolvedValue({
      id: USER_ID,
      email: 'editor@example.test',
      sessions: [
        {
          id: 'sid-1',
          expiresAt: new Date(Date.now() + 3_600_000).toISOString(),
        },
      ],
    }),
    find: vi.fn().mockResolvedValue({
      docs: [{ id: USER_ID, email: 'auto@example.test' }],
    }),
    ...overrides,
  };
}

describe('grantRolesStrategy', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getUserGrantRoles.mockResolvedValue(['editor']);
  });

  it('authenticates Bearer, JWT, and CSRF-checked cookie tokens and checks sessions', async () => {
    const exp = Math.floor(Date.now() / 1000) + FUTURE_OFFSET_SEC;
    const validToken = signJwt({
      id: USER_ID,
      collection: 'users',
      sid: 'sid-1',
      exp,
    });
    const payload = makePayload();

    const bearer = await grantRolesStrategy.authenticate({
      headers: new Headers([['Authorization', `Bearer ${validToken}`]]),
      payload: payload as never,
      req: {} as never,
    });
    expect(bearer.user?.roles).toEqual(['editor']);
    expect(mocks.primeRequestRoles).toHaveBeenCalledWith(expect.anything(), [
      'editor',
    ]);

    const allowedCookie = await grantRolesStrategy.authenticate({
      headers: new Headers([
        ['Cookie', `payload-token=${validToken}`],
        ['Origin', 'https://goldgetters.be'],
      ]),
      payload: payload as never,
      req: { method: 'POST' } as never,
    });
    expect(allowedCookie.user?.id).toBe(USER_ID);

    const blockedOriginCookie = await grantRolesStrategy.authenticate({
      headers: new Headers([
        ['Cookie', `payload-token=${validToken}`],
        ['Origin', 'https://evil.example'],
      ]),
      payload: payload as never,
      req: { method: 'POST' } as never,
    });
    expect(blockedOriginCookie.user).toBeNull();

    const secFetchSameOrigin = await grantRolesStrategy.authenticate({
      headers: new Headers([
        ['Cookie', `payload-token=${validToken}`],
        ['Sec-Fetch-Site', 'same-origin'],
      ]),
      payload: payload as never,
      req: { method: 'GET' } as never,
    });
    expect(secFetchSameOrigin.user?.id).toBe(USER_ID);

    const secFetchNav = await grantRolesStrategy.authenticate({
      headers: new Headers([
        ['Cookie', `payload-token=${validToken}`],
        ['Sec-Fetch-Site', 'cross-site'],
        ['Sec-Fetch-Mode', 'navigate'],
        ['Sec-Fetch-Dest', 'document'],
      ]),
      payload: payload as never,
      req: { method: 'GET' } as never,
    });
    expect(secFetchNav.user?.id).toBe(USER_ID);
  });

  it('rejects expired, tampered, wrong-version, and revoked-session tokens', async () => {
    const payload = makePayload();
    const exp = Math.floor(Date.now() / 1000) + FUTURE_OFFSET_SEC;

    const expiredToken = signJwt({
      id: USER_ID,
      collection: 'users',
      sid: 'sid-1',
      exp: Math.floor(Date.now() / 1000) - PAST_OFFSET_SEC,
    });
    expect(
      (
        await grantRolesStrategy.authenticate({
          headers: new Headers([['Authorization', `JWT ${expiredToken}`]]),
          payload: payload as never,
        })
      ).user,
    ).toBeNull();

    const badVersion = signJwt(
      { id: USER_ID, collection: 'users', sid: 'sid-1', exp },
      { authVersion: 99 },
    );
    expect(
      (
        await grantRolesStrategy.authenticate({
          headers: new Headers([['Authorization', `JWT ${badVersion}`]]),
          payload: payload as never,
        })
      ).user,
    ).toBeNull();

    const validToken = signJwt({
      id: USER_ID,
      collection: 'users',
      sid: 'sid-1',
      exp,
    });
    payload.findByID.mockResolvedValueOnce({
      id: USER_ID,
      email: 'editor@example.test',
      sessions: [
        { id: 'sid-1', expiresAt: new Date(Date.now() - 1000).toISOString() },
      ],
    });
    expect(
      (
        await grantRolesStrategy.authenticate({
          headers: new Headers([['Authorization', `JWT ${validToken}`]]),
          payload: payload as never,
        })
      ).user,
    ).toBeNull();

    const wrongSession = signJwt({
      id: USER_ID,
      collection: 'users',
      sid: 'sid-revoked',
      exp,
    });
    expect(
      (
        await grantRolesStrategy.authenticate({
          headers: new Headers([['Authorization', `JWT ${wrongSession}`]]),
          payload: payload as never,
        })
      ).user,
    ).toBeNull();

    expect(
      (
        await grantRolesStrategy.authenticate({
          headers: new Headers([['Authorization', 'JWT not.a.jwt']]),
          payload: payload as never,
        })
      ).user,
    ).toBeNull();

    const missingExpToken = signJwt({
      id: USER_ID,
      collection: 'users',
      sid: 'sid-1',
    });
    expect(
      (
        await grantRolesStrategy.authenticate({
          headers: new Headers([['Authorization', `JWT ${missingExpToken}`]]),
          payload: payload as never,
        })
      ).user,
    ).toBeNull();
  });

  it('supports dev autoLogin unless DisableAutologin header is set', async () => {
    const payload = makePayload({
      config: {
        cookiePrefix: 'payload',
        csrf: [],
        admin: {
          user: 'users',
          autoLogin: { email: 'auto@example.test', prefillOnly: false },
        },
        auth: { jwtOrder: ['Bearer', 'JWT', 'cookie'] },
      },
    });

    const auto = await grantRolesStrategy.authenticate({
      headers: new Headers(),
      payload: payload as never,
    });
    expect(auto.user?.id).toBe(USER_ID);

    const disabled = await grantRolesStrategy.authenticate({
      headers: new Headers([['DisableAutologin', 'true']]),
      payload: payload as never,
    });
    expect(disabled.user).toBeNull();
  });
});
