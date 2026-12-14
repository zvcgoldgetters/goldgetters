import { after } from 'next/server';
import nodemailer from 'nodemailer';
import type { PayloadEmailAdapter, SendEmailOptions } from 'payload';
import { extractSafeSmtpError } from '@/lib/email/safe-error';

type PayloadEmailAdapterOptions = {
  smtpHost: string;
  smtpPass: string;
  smtpPort: number;
  smtpUser: string;
  fromAddress: string;
  fromName: string;
  schedule?: (task: () => Promise<void>) => void;
};

const SMTP_TLS_PORT = 465;
const safeTransportCodes = new Set([
  'EAUTH',
  'ECONNECTION',
  'ECONNREFUSED',
  'ECONNRESET',
  'EDNS',
  'EENVELOPE',
  'EAI_AGAIN',
  'EHOSTUNREACH',
  'EMESSAGE',
  'ENOTFOUND',
  'ESOCKET',
  'ETIMEDOUT',
  'ETLS',
  'EPIPE',
]);

function safeTransportCode(error: unknown): string {
  if (!error || typeof error !== 'object' || !('code' in error)) {
    return 'unknown';
  }

  const code = error.code;

  return typeof code === 'string' && safeTransportCodes.has(code)
    ? code
    : 'unknown';
}

function scheduleEmailDelivery(task: () => Promise<void>): void {
  try {
    after(task);
  } catch {
    setTimeout(() => {
      void task();
    }, 0);
  }
}

function formatFromAddress(
  from: SendEmailOptions['from'],
  options: PayloadEmailAdapterOptions,
): string {
  if (typeof from === 'string') {
    return from;
  }

  if (from) {
    return `"${from.name ?? options.fromName}" <${from.address}>`;
  }

  return `"${options.fromName}" <${options.fromAddress}>`;
}

export function createPayloadEmailAdapter(
  options: PayloadEmailAdapterOptions,
): PayloadEmailAdapter {
  const isImplicitTls = options.smtpPort === SMTP_TLS_PORT;
  const schedule = options.schedule ?? scheduleEmailDelivery;
  const transporter = nodemailer.createTransport({
    host: options.smtpHost,
    port: options.smtpPort,
    secure: isImplicitTls,
    ...(isImplicitTls ? {} : { requireTLS: true }),
    auth: {
      user: options.smtpUser,
      pass: options.smtpPass,
    },
  });

  return ({ payload }) => ({
    name: 'goldgetters-nodemailer',
    defaultFromAddress: options.fromAddress,
    defaultFromName: options.fromName,
    sendEmail: (message: SendEmailOptions) => {
      if (!options.smtpHost || !options.smtpUser || !options.smtpPass) {
        payload.logger.error(
          'Payload email delivery is not configured. Set SMTP_HOST, SMTP_USER, and SMTP_PASS.',
        );
        return Promise.resolve(undefined);
      }

      schedule(async () => {
        try {
          const result = await transporter.sendMail({
            ...message,
            from: formatFromAddress(message.from, options),
          });
          const rejectedCount = Array.isArray(result.rejected)
            ? result.rejected.length
            : 0;

          if (rejectedCount > 0) {
            const acceptedCount = Array.isArray(result.accepted)
              ? result.accepted.length
              : 0;
            payload.logger.error(
              {
                event: 'email_delivery_partial_failure',
                acceptedCount,
                rejectedCount,
              },
              'Payload email delivery partially failed.',
            );
            return;
          }

          payload.logger.info(
            { event: 'email_delivery_succeeded' },
            'Payload email delivery succeeded.',
          );
        } catch (err) {
          payload.logger.error(
            {
              ...extractSafeSmtpError(err),
              event: 'email_delivery_failed',
              errorCode: safeTransportCode(err),
            },
            'Payload email delivery failed.',
          );
        }
      });

      return Promise.resolve(undefined);
    },
  });
}
