import { getPayload } from 'payload';
import config from '../../payload.config';
import { requestOtpLogin, verifyOtpLogin } from '../../payload/auth/otp';

const payload = await getPayload({ config });
process.send?.({ ready: true });
process.once(
  'message',
  // This child handles exactly one IPC request before shutting down.
  // eslint-disable-next-line @typescript-eslint/no-misused-promises
  async (message: {
    action: string;
    email: string;
    ip: string;
    code?: string;
  }) => {
    try {
      const result =
        message.action === 'request'
          ? await requestOtpLogin({
              email: message.email,
              ip: message.ip,
              payload,
              sendEmail: false,
            })
          : await verifyOtpLogin({
              email: message.email,
              code: message.code ?? '',
              payload,
            });
      process.send?.({
        ok: result.ok,
        issuedCode: 'issuedCode' in result ? result.issuedCode : undefined,
      });
    } catch (error) {
      process.send?.({
        error: error instanceof Error ? error.stack : String(error),
      });
    } finally {
      await payload.destroy();
      process.disconnect?.();
    }
  },
);
