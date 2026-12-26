// @vitest-environment node
import { mkdtempSync, rmSync } from 'node:fs';
import { fork } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Migration } from 'payload';
import { getPayload } from 'payload';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { migrations } from '../../migrations';
import { provisionFirstAdministrator } from './provision';
import { withAuthDatabase } from './sqliteRetry';
import {
  generateOtpCode,
  hashOtpCode,
  OTP_MAX_REQUESTS_PER_EMAIL,
  OTP_MAX_REQUESTS_PER_IP,
  OTP_MAX_VERIFY_ATTEMPTS,
  OTP_TTL_MS,
  requestOtpLogin,
  timingSafeHexEqual,
  verifyOtpLogin,
} from './otp';

const directory = mkdtempSync(join(tmpdir(), 'goldgetters-otp-auth-'));
// eslint-disable-next-line functional/no-let
let payload: Awaited<ReturnType<typeof getPayload>>;

beforeAll(async () => {
  vi.stubEnv('DATABASE_URI', `file:${join(directory, 'payload.db')}`);
  vi.stubEnv('PAYLOAD_SECRET', 'test-secret-for-otp-auth-integration');
  vi.stubEnv('PAYLOAD_MIGRATING', 'true');
  const { default: config } = await import('../../payload.config');
  payload = await getPayload({ config: await config, key: directory });
  await payload.db.migrate({
    migrations: migrations as unknown as Migration[],
  });
  await provisionFirstAdministrator(payload, 'initial-admin@example.test');
}, 120_000);

afterAll(async () => {
  if (payload) {
    await payload.destroy();
  }
  vi.unstubAllEnvs();
  rmSync(directory, { recursive: true, force: true });
});

async function concurrentWorkers(
  messages: { action: string; email: string; ip: string; code?: string }[],
) {
  const workers = messages.map(() =>
    fork('tests/helpers/otp-concurrent-worker.ts', [], {
      execArgv: ['--import', 'tsx'],
      env: process.env,
      silent: true,
    }),
  );
  try {
    await Promise.all(
      workers.map(
        (worker) =>
          new Promise<void>((resolve, reject) => {
            worker.once('message', () => resolve());
            worker.once('error', reject);
            worker.once('exit', (code) => {
              if (code !== 0) {
                reject(new Error(`Worker exited: ${code}`));
              }
            });
          }),
      ),
    );
    const results = workers.map(
      (worker) =>
        new Promise<{ ok?: boolean; issuedCode?: string; error?: string }>(
          (resolve, reject) => {
            worker.once('message', (message) =>
              resolve(
                message as {
                  ok?: boolean;
                  issuedCode?: string;
                  error?: string;
                },
              ),
            );
            worker.once('error', reject);
          },
        ),
    );
    workers.forEach((worker, index) => worker.send(messages[index]));
    return await Promise.all(results);
  } finally {
    workers.forEach((worker) => worker.kill());
  }
}

describe('passwordless OTP authentication', () => {
  it('enforces single use and quotas across separate database clients', async () => {
    const email = 'parallel-clients@example.test';
    await payload.create({
      collection: 'users',
      overrideAccess: true,
      data: { email, roles: ['editor'] },
    });
    const issued = await concurrentWorkers(
      Array.from({ length: 5 }, (_, index) => ({
        action: 'request',
        email,
        ip: `198.51.100.${index + 101}`,
      })),
    );
    expect(issued.map((item) => item.error).filter(Boolean)).toEqual([]);
    expect(issued.filter((item) => item.issuedCode)).toHaveLength(
      OTP_MAX_REQUESTS_PER_EMAIL,
    );
    const active = await payload.find({
      collection: 'auth-otps',
      overrideAccess: true,
      where: {
        and: [{ email: { equals: email } }, { consumedAt: { exists: false } }],
      },
    });
    expect(active.totalDocs).toBe(1);
    // One of the three issued codes is active. The persisted hash identifies it.
    const activeCode = issued
      .map((item) => item.issuedCode)
      .find(
        (code) =>
          code &&
          hashOtpCode(email, code, payload.secret) === active.docs[0]?.codeHash,
      );
    expect(activeCode).toBeDefined();
    const redeemed = await concurrentWorkers(
      Array.from({ length: 5 }, () => ({
        action: 'verify',
        email,
        ip: '198.51.100.200',
        code: activeCode,
      })),
    );
    expect(redeemed.map((item) => item.error).filter(Boolean)).toEqual([]);
    expect(redeemed.filter((item) => item.ok)).toHaveLength(1);

    const guessesEmail = 'parallel-guesses@example.test';
    await payload.create({
      collection: 'users',
      overrideAccess: true,
      data: { email: guessesEmail, roles: ['editor'] },
    });
    const guessOtp = await requestOtpLogin({
      email: guessesEmail,
      ip: '192.0.2.112',
      payload,
      sendEmail: false,
    });
    const wrongCode = guessOtp.issuedCode === '000000' ? '111111' : '000000';
    const guesses = await concurrentWorkers(
      Array.from({ length: 5 }, () => ({
        action: 'verify',
        email: guessesEmail,
        ip: '192.0.2.112',
        code: wrongCode,
      })),
    );
    expect(guesses.map((item) => item.error).filter(Boolean)).toEqual([]);
    expect(guesses.every((item) => !item.ok)).toBe(true);
    expect(
      await verifyOtpLogin({
        email: guessesEmail,
        code: guessOtp.issuedCode ?? '',
        payload,
      }),
    ).toEqual({ ok: false });

    const ip = '192.0.2.111';
    await Array.from({ length: OTP_MAX_REQUESTS_PER_IP - 2 }).reduce(
      async (previous, _, index) => {
        await previous;
        await requestOtpLogin({
          email: `prefill-${index}@example.test`,
          ip,
          payload,
          sendEmail: false,
        });
      },
      Promise.resolve(),
    );
    const requests = await concurrentWorkers(
      Array.from({ length: 4 }, (_, index) => ({
        action: 'request',
        email: `unknown-parallel-${index}@example.test`,
        ip,
      })),
    );
    expect(requests.map((item) => item.error).filter(Boolean)).toEqual([]);
    expect(requests.filter((item) => item.ok)).toHaveLength(2);
  }, 120_000);

  it('generates 6-digit codes and verifies HMAC hashes in constant time', () => {
    const code = generateOtpCode();
    expect(code).toMatch(/^\d{6}$/);

    const hashA = hashOtpCode('User@Example.test', code, 'secret-one');
    const hashB = hashOtpCode(' user@example.test ', code, 'secret-one');
    const hashWrong = hashOtpCode('user@example.test', '000000', 'secret-one');

    expect(hashA).toBe(hashB);
    expect(timingSafeHexEqual(hashA, hashB)).toBe(true);
    expect(timingSafeHexEqual(hashA, hashWrong)).toBe(false);
  });

  it('prevents account enumeration, enforces single-use and max attempts, and rejects password login', async () => {
    const unknownReq = await requestOtpLogin({
      email: 'unknown@example.test',
      ip: '198.51.100.1',
      payload,
      sendEmail: false,
    });
    expect(unknownReq.ok).toBe(true);
    expect(unknownReq.issuedCode).toBeUndefined();

    const editor = await payload.create({
      collection: 'users',
      overrideAccess: true,
      data: {
        email: 'editor-otp@example.test',
        roles: ['editor'],
      },
    });

    await expect(
      payload.login({
        collection: 'users',
        data: {
          email: 'editor-otp@example.test',
          password: 'TestPassword123!',
        },
      }),
    ).rejects.toThrow();

    const req = await requestOtpLogin({
      email: 'EDITOR-OTP@example.test',
      ip: '198.51.100.2',
      payload,
      sendEmail: false,
    });
    expect(req.ok).toBe(true);
    expect(req.issuedCode).toMatch(/^\d{6}$/);

    const expired = await verifyOtpLogin({
      code: req.issuedCode ?? '',
      email: 'editor-otp@example.test',
      now: new Date(Date.now() + OTP_TTL_MS + 1000),
      payload,
    });
    expect(expired).toEqual({ ok: false });

    const verified = await verifyOtpLogin({
      code: req.issuedCode ?? '',
      email: 'editor-otp@example.test',
      payload,
    });
    expect(verified.ok).toBe(true);
    if (!verified.ok) {
      return;
    }
    expect(verified.user.id).toBe(editor.id);
    expect(verified.user.roles).toEqual(['editor']);

    const authCheck = await payload.auth({
      headers: new Headers([['Cookie', `payload-token=${verified.token}`]]),
    });
    expect(authCheck.user?.id).toBe(editor.id);
    expect(authCheck.user?.roles).toEqual(['editor']);

    const replay = await verifyOtpLogin({
      code: req.issuedCode ?? '',
      email: 'editor-otp@example.test',
      payload,
    });
    expect(replay).toEqual({ ok: false });

    const req2 = await requestOtpLogin({
      email: 'editor-otp@example.test',
      ip: '198.51.100.3',
      payload,
      sendEmail: false,
    });
    expect(req2.ok).toBe(true);
    const wrongCode = req2.issuedCode === '000000' ? '111111' : '000000';
    await Array.from({ length: OTP_MAX_VERIFY_ATTEMPTS }).reduce(
      async (prev) => {
        await prev;
        const failed = await verifyOtpLogin({
          code: wrongCode,
          email: 'editor-otp@example.test',
          payload,
        });
        expect(failed).toEqual({ ok: false });
      },
      Promise.resolve(),
    );
    const lockedOut = await verifyOtpLogin({
      code: req2.issuedCode ?? '',
      email: 'editor-otp@example.test',
      payload,
    });
    expect(lockedOut).toEqual({ ok: false });

    // Issuing a replacement OTP invalidates any prior unconsumed OTP
    await payload.create({
      collection: 'users',
      overrideAccess: true,
      data: {
        email: 'replacement-otp@example.test',
        roles: ['editor'],
      },
    });
    const priorReq = await requestOtpLogin({
      email: 'replacement-otp@example.test',
      ip: '198.51.100.4',
      payload,
      sendEmail: false,
    });
    const replacementReq = await requestOtpLogin({
      email: 'replacement-otp@example.test',
      ip: '198.51.100.5',
      payload,
      sendEmail: false,
    });
    expect(priorReq.ok && replacementReq.ok).toBe(true);
    expect(priorReq.issuedCode).toMatch(/^\d{6}$/);
    expect(replacementReq.issuedCode).toMatch(/^\d{6}$/);

    const priorAfterReplacement = await verifyOtpLogin({
      code: priorReq.issuedCode ?? '',
      email: 'replacement-otp@example.test',
      payload,
    });
    expect(priorAfterReplacement).toEqual({ ok: false });

    const replacementValid = await verifyOtpLogin({
      code: replacementReq.issuedCode ?? '',
      email: 'replacement-otp@example.test',
      payload,
    });
    expect(replacementValid.ok).toBe(true);
  });

  it('enforces per-email and per-IP rate limits', async () => {
    await payload.create({
      collection: 'users',
      overrideAccess: true,
      data: {
        email: 'ratelimit@example.test',
        roles: ['member'],
      },
    });

    const baseTime = new Date();
    await Array.from({ length: OTP_MAX_REQUESTS_PER_EMAIL }).reduce(
      async (prev, _unused, index) => {
        await prev;
        const res = await requestOtpLogin({
          email: 'ratelimit@example.test',
          ip: `203.0.113.${index + 1}`,
          now: baseTime,
          payload,
          sendEmail: false,
        });
        expect(res.ok).toBe(true);
        expect(res.issuedCode).toMatch(/^\d{6}$/);
      },
      Promise.resolve(),
    );

    const emailLimited = await requestOtpLogin({
      email: 'ratelimit@example.test',
      ip: '203.0.113.99',
      now: baseTime,
      payload,
      sendEmail: false,
    });
    expect(emailLimited.ok).toBe(true);
    expect(emailLimited.issuedCode).toBeUndefined();

    const sharedIp = '192.0.2.50';
    await Array.from({ length: OTP_MAX_REQUESTS_PER_IP }).reduce(
      async (prev, _unused, index) => {
        await prev;
        const email = `ip-user-${index}@example.test`;
        await payload.create({
          collection: 'users',
          overrideAccess: true,
          data: { email, roles: ['member'] },
        });
        const res = await requestOtpLogin({
          email,
          ip: sharedIp,
          now: baseTime,
          payload,
          sendEmail: false,
        });
        expect(res.ok).toBe(true);
      },
      Promise.resolve(),
    );

    const ipBlocked = await requestOtpLogin({
      email: 'ratelimit@example.test',
      ip: sharedIp,
      now: baseTime,
      payload,
      sendEmail: false,
    });
    expect(ipBlocked).toEqual({ ok: false, rateLimitedIp: true });
  });
  it('atomically enforces single use, concurrent guess limits, replacement and quota', async () => {
    await payload.create({
      collection: 'users',
      overrideAccess: true,
      data: { email: 'races@example.test', roles: ['editor'] },
    });
    const issued = await requestOtpLogin({
      email: 'races@example.test',
      ip: '192.0.2.201',
      payload,
      sendEmail: false,
    });
    expect(issued.issuedCode).toBeDefined();
    const redemptions = await Promise.all(
      Array.from({ length: 8 }, () =>
        verifyOtpLogin({
          email: 'races@example.test',
          code: issued.issuedCode ?? '',
          payload,
        }),
      ),
    );
    expect(redemptions.filter((result) => result.ok)).toHaveLength(1);

    const attempts = await requestOtpLogin({
      email: 'races@example.test',
      ip: '192.0.2.202',
      payload,
      sendEmail: false,
    });
    const wrong = attempts.issuedCode === '000000' ? '111111' : '000000';
    await Promise.all(
      Array.from({ length: OTP_MAX_VERIFY_ATTEMPTS }, () =>
        verifyOtpLogin({ email: 'races@example.test', code: wrong, payload }),
      ),
    );
    expect(
      (
        await verifyOtpLogin({
          email: 'races@example.test',
          code: attempts.issuedCode ?? '',
          payload,
        })
      ).ok,
    ).toBe(false);

    await payload.create({
      collection: 'users',
      overrideAccess: true,
      data: { email: 'replacement-race@example.test', roles: ['editor'] },
    });
    const requests = await Promise.all(
      Array.from({ length: 8 }, (_, index) =>
        requestOtpLogin({
          email: 'replacement-race@example.test',
          ip: `192.0.2.${index + 20}`,
          payload,
          sendEmail: false,
        }),
      ),
    );
    expect(requests.filter((result) => result.issuedCode)).toHaveLength(
      OTP_MAX_REQUESTS_PER_EMAIL,
    );
    const candidates = requests.flatMap((result) =>
      result.issuedCode ? [result.issuedCode] : [],
    );
    const results = await Promise.all(
      candidates.map((code) =>
        verifyOtpLogin({
          email: 'replacement-race@example.test',
          code,
          payload,
        }),
      ),
    );
    expect(results.filter((result) => result.ok)).toHaveLength(1);

    const shared = '192.0.2.240';
    const limited = await Promise.all(
      Array.from({ length: OTP_MAX_REQUESTS_PER_IP + 4 }, (_, index) =>
        requestOtpLogin({
          email: `unknown-${index}@example.test`,
          ip: shared,
          payload,
          sendEmail: false,
        }),
      ),
    );
    expect(limited.filter((result) => result.ok)).toHaveLength(
      OTP_MAX_REQUESTS_PER_IP,
    );
    expect(limited.filter((result) => !result.ok)).toHaveLength(4);
  });

  it('returns the same response when login email delivery fails', async () => {
    const email = 'mail-failure@example.test';
    await payload.create({
      collection: 'users',
      overrideAccess: true,
      data: { email, roles: ['editor'] },
    });

    const sendEmail = vi
      .spyOn(payload, 'sendEmail')
      .mockRejectedValueOnce(new Error('SMTP unavailable'));
    const logError = vi
      .spyOn(payload.logger, 'error')
      .mockImplementation(() => undefined);

    const known = await requestOtpLogin({
      email,
      ip: '198.51.100.31',
      payload,
    });
    expect(known.ok).toBe(true);
    expect(known.issuedCode).toMatch(/^\d{6}$/);
    expect(sendEmail).toHaveBeenCalledTimes(1);
    expect(logError).toHaveBeenCalled();

    const unknown = await requestOtpLogin({
      email: 'missing-delivery@example.test',
      ip: '198.51.100.32',
      payload,
    });
    expect(unknown).toEqual({ ok: true });
    expect(sendEmail).toHaveBeenCalledTimes(1);

    sendEmail.mockRestore();
    logError.mockRestore();
  });

  it('matches stored account emails case-insensitively', async () => {
    const email = 'legacy-case@example.test';
    const user = await payload.create({
      collection: 'users',
      overrideAccess: true,
      data: { email, roles: ['editor'] },
    });
    // Simulate a legacy record stored with mixed case.
    await withAuthDatabase(payload, (client) =>
      client.execute({
        sql: 'UPDATE users SET email = ? WHERE id = ?',
        args: ['Legacy-Case@Example.test', user.id],
      }),
    );

    const req = await requestOtpLogin({
      email,
      ip: '198.51.100.33',
      payload,
      sendEmail: false,
    });
    expect(req.issuedCode).toMatch(/^\d{6}$/);

    const verified = await verifyOtpLogin({
      email,
      code: req.issuedCode ?? '',
      payload,
    });
    expect(verified.ok).toBe(true);
    if (!verified.ok) {
      return;
    }
    expect(verified.user.id).toBe(user.id);
  });
});
