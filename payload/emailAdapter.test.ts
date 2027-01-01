import { after } from 'next/server';
import nodemailer from 'nodemailer';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createPayloadEmailAdapter } from './emailAdapter';

vi.mock('next/server', () => ({
  after: vi.fn(),
}));

vi.mock('nodemailer', () => ({
  default: {
    createTransport: vi.fn(),
  },
}));

const SMTP_STARTTLS_PORT = 587;
const SMTP_IMPLICIT_TLS_PORT = 465;

describe('Payload email adapter', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('enforces STARTTLS via requireTLS on port 587 and resolves before scheduled SMTP delivery runs', async () => {
    const sendMail = vi.fn().mockImplementation(
      () =>
        new Promise<{ messageId: string }>(() => {
          // Intentionally left pending to prove sendEmail returns without waiting on SMTP.
        }),
    );
    const logError = vi.fn();
    vi.mocked(nodemailer.createTransport).mockReturnValue({
      sendMail,
    } as never);

    const adapter = createPayloadEmailAdapter({
      fromAddress: 'noreply@example.test',
      fromName: 'Goldgetters',
      smtpHost: 'smtp.example.test',
      smtpPass: 'password',
      smtpPort: SMTP_STARTTLS_PORT,
      smtpUser: 'smtp-user',
    });

    await expect(
      adapter({ payload: { logger: { error: logError } } as never }).sendEmail({
        html: '<p>Reset password</p>',
        subject: 'Reset your password',
        to: 'member@example.test',
      }),
    ).resolves.toBeUndefined();

    expect(nodemailer.createTransport).toHaveBeenCalledWith({
      auth: { pass: 'password', user: 'smtp-user' },
      host: 'smtp.example.test',
      port: SMTP_STARTTLS_PORT,
      requireTLS: true,
      secure: false,
    });
    expect(after).toHaveBeenCalledTimes(1);
    expect(sendMail).not.toHaveBeenCalled();

    const scheduledTask = vi.mocked(after).mock.calls[0]?.[0] as
      (() => Promise<void>) | undefined;
    expect(typeof scheduledTask).toBe('function');

    void scheduledTask?.();
    expect(sendMail).toHaveBeenCalledWith({
      from: '"Goldgetters" <noreply@example.test>',
      html: '<p>Reset password</p>',
      subject: 'Reset your password',
      to: 'member@example.test',
    });
    expect(logError).not.toHaveBeenCalled();
  });

  it('logs success without recipient or message metadata', async () => {
    const sendMail = vi.fn().mockResolvedValue({ messageId: 'private-id' });
    const logError = vi.fn();
    const logInfo = vi.fn();
    const schedule = vi.fn<(task: () => Promise<void>) => void>();
    vi.mocked(nodemailer.createTransport).mockReturnValue({
      sendMail,
    } as never);

    const adapter = createPayloadEmailAdapter({
      fromAddress: 'noreply@example.test',
      fromName: 'Goldgetters',
      smtpHost: 'smtp.example.test',
      smtpPass: 'fixture-smtp-secret',
      smtpPort: SMTP_STARTTLS_PORT,
      smtpUser: 'smtp-user',
      schedule,
    });

    await adapter({
      payload: { logger: { error: logError, info: logInfo } } as never,
    }).sendEmail({
      html: '<p>fixture-body-secret</p>',
      subject: 'fixture-private-subject',
      text: 'fixture-body-secret',
      to: 'member@example.test',
    });
    expect(sendMail).not.toHaveBeenCalled();

    await schedule.mock.calls[0]?.[0]();

    expect(sendMail).toHaveBeenCalledTimes(1);
    expect(logInfo).toHaveBeenCalledWith(
      { event: 'email_delivery_succeeded' },
      'Payload email delivery succeeded.',
    );
    expect(logError).not.toHaveBeenCalled();
    const loggedValues = JSON.stringify(logInfo.mock.calls);
    [
      'fixture-smtp-secret',
      'fixture-body-secret',
      'fixture-private-subject',
      'member@example.test',
      'private-id',
    ].forEach((secret) => expect(loggedValues).not.toContain(secret));
  });

  it('uses implicit TLS without requireTLS on port 465', () => {
    vi.mocked(nodemailer.createTransport).mockReturnValue({
      sendMail: vi.fn(),
    } as never);

    createPayloadEmailAdapter({
      fromAddress: 'noreply@example.test',
      fromName: 'Goldgetters',
      smtpHost: 'smtp.example.test',
      smtpPass: 'password',
      smtpPort: SMTP_IMPLICIT_TLS_PORT,
      smtpUser: 'smtp-user',
    });

    expect(nodemailer.createTransport).toHaveBeenCalledWith({
      auth: { pass: 'password', user: 'smtp-user' },
      host: 'smtp.example.test',
      port: SMTP_IMPLICIT_TLS_PORT,
      secure: true,
    });
  });

  it('falls back to asynchronous timer scheduling when called outside a Next request scope', async () => {
    const sendMail = vi.fn().mockResolvedValue({ messageId: 'message-id' });
    const logError = vi.fn();
    const logInfo = vi.fn();
    vi.mocked(after).mockImplementation(() => {
      throw new Error('outside request scope');
    });
    vi.mocked(nodemailer.createTransport).mockReturnValue({
      sendMail,
    } as never);

    const adapter = createPayloadEmailAdapter({
      fromAddress: 'noreply@example.test',
      fromName: 'Goldgetters',
      smtpHost: 'smtp.example.test',
      smtpPass: 'password',
      smtpPort: SMTP_STARTTLS_PORT,
      smtpUser: 'smtp-user',
    });

    await expect(
      adapter({
        payload: { logger: { error: logError, info: logInfo } } as never,
      }).sendEmail({
        subject: 'Reset your password',
        to: 'member@example.test',
      }),
    ).resolves.toBeUndefined();

    expect(sendMail).not.toHaveBeenCalled();
    await vi.waitFor(() => {
      expect(sendMail).toHaveBeenCalledTimes(1);
    });
    expect(logError).not.toHaveBeenCalled();
    expect(logInfo).toHaveBeenCalledWith(
      { event: 'email_delivery_succeeded' },
      'Payload email delivery succeeded.',
    );
  });

  it('logs an error and resolves cleanly without scheduling when SMTP is not configured', async () => {
    const logError = vi.fn();
    const adapter = createPayloadEmailAdapter({
      fromAddress: 'noreply@example.test',
      fromName: 'Goldgetters',
      smtpHost: '',
      smtpPass: '',
      smtpPort: SMTP_STARTTLS_PORT,
      smtpUser: '',
    });

    await expect(
      adapter({ payload: { logger: { error: logError } } as never }).sendEmail({
        subject: 'Reset your password',
        to: 'member@example.test',
      }),
    ).resolves.toBeUndefined();

    expect(after).not.toHaveBeenCalled();
    expect(logError).toHaveBeenCalledWith(
      'Payload email delivery is not configured. Set SMTP_HOST, SMTP_USER, and SMTP_PASS.',
    );
  });

  it('logs sanitized transport failures inside the background task without leaking recipients, tokens, or credentials', async () => {
    const transportError = Object.assign(
      new Error(
        '535 Authentication failed for smtp-user / password; reset-token-123 for member@example.test',
      ),
      {
        code: 'EAUTH',
        response: '535 5.7.8 Rejected recipient member@example.test',
        responseCode: 535,
        rejected: ['member@example.test'],
      },
    );
    const sendMail = vi.fn().mockRejectedValue(transportError);
    const logError = vi.fn();
    const logInfo = vi.fn();
    vi.mocked(nodemailer.createTransport).mockReturnValue({
      sendMail,
    } as never);

    const adapter = createPayloadEmailAdapter({
      fromAddress: 'noreply@example.test',
      fromName: 'Goldgetters',
      smtpHost: 'smtp.example.test',
      smtpPass: 'password',
      smtpPort: SMTP_STARTTLS_PORT,
      smtpUser: 'smtp-user',
    });

    await expect(
      adapter({
        payload: { logger: { error: logError, info: logInfo } } as never,
      }).sendEmail({
        html: '<p>fixture-body-secret</p>',
        subject: 'fixture-private-subject',
        text: 'fixture-body-secret',
        to: 'member@example.test',
      }),
    ).resolves.toBeUndefined();

    const scheduledTask = vi.mocked(after).mock.calls[0]?.[0] as
      (() => Promise<void>) | undefined;
    await scheduledTask?.();
    expect(logError).toHaveBeenCalledWith(
      { event: 'email_delivery_failed', errorCode: 'EAUTH', responseCode: 535 },
      'Payload email delivery failed.',
    );
    expect(logInfo).not.toHaveBeenCalled();
    const loggedValues = JSON.stringify(logError.mock.calls);
    [
      'fixture-smtp-secret',
      'fixture-body-secret',
      'fixture-private-subject',
      'member@example.test',
      'reset-token-123',
      'password',
      'smtp-user',
    ].forEach((secret) => expect(loggedValues).not.toContain(secret));
  });

  it('records partial recipient rejection without logging addresses', async () => {
    const sendMail = vi.fn().mockResolvedValue({
      accepted: ['accepted@example.test'],
      rejected: ['rejected@example.test'],
    });
    const logError = vi.fn();
    const logInfo = vi.fn();
    const schedule = vi.fn<(task: () => Promise<void>) => void>();
    vi.mocked(nodemailer.createTransport).mockReturnValue({
      sendMail,
    } as never);

    const adapter = createPayloadEmailAdapter({
      fromAddress: 'noreply@example.test',
      fromName: 'Goldgetters',
      smtpHost: 'smtp.example.test',
      smtpPass: 'fixture-smtp-secret',
      smtpPort: SMTP_STARTTLS_PORT,
      smtpUser: 'smtp-user',
      schedule,
    });

    await adapter({
      payload: { logger: { error: logError, info: logInfo } } as never,
    }).sendEmail({
      subject: 'Synthetic subject',
      text: 'Synthetic body',
      to: ['accepted@example.test', 'rejected@example.test'],
    });
    await schedule.mock.calls[0]?.[0]();

    expect(logError).toHaveBeenCalledWith(
      {
        event: 'email_delivery_partial_failure',
        acceptedCount: 1,
        rejectedCount: 1,
      },
      'Payload email delivery partially failed.',
    );
    expect(logInfo).not.toHaveBeenCalled();
    const loggedValues = JSON.stringify(logError.mock.calls);
    expect(loggedValues).not.toContain('accepted@example.test');
    expect(loggedValues).not.toContain('rejected@example.test');
    expect(loggedValues).not.toContain('Synthetic body');
  });

  it('uses a fixed failure code for unknown transport errors', async () => {
    const sendMail = vi
      .fn()
      .mockRejectedValue(
        Object.assign(new Error('private data'), { code: 'SECRET' }),
      );
    const logError = vi.fn();
    const logInfo = vi.fn();
    vi.mocked(nodemailer.createTransport).mockReturnValue({
      sendMail,
    } as never);

    const adapter = createPayloadEmailAdapter({
      fromAddress: 'noreply@example.test',
      fromName: 'Goldgetters',
      smtpHost: 'smtp.example.test',
      smtpPass: 'fixture-smtp-secret',
      smtpPort: SMTP_STARTTLS_PORT,
      smtpUser: 'smtp-user',
    });

    await adapter({
      payload: { logger: { error: logError, info: logInfo } } as never,
    }).sendEmail({
      subject: 'Synthetic subject',
      text: 'Synthetic body',
      to: 'member@example.test',
    });

    const scheduledTask = vi.mocked(after).mock.calls[0]?.[0] as
      (() => Promise<void>) | undefined;
    await scheduledTask?.();

    expect(logError).toHaveBeenCalledWith(
      { event: 'email_delivery_failed', errorCode: 'unknown' },
      'Payload email delivery failed.',
    );
    expect(JSON.stringify(logError.mock.calls)).not.toContain('private data');
  });
});
