import { afterEach, describe, expect, it, vi } from 'vitest';
import { register } from './instrumentation';

describe('production configuration startup check', () => {
  afterEach(() => vi.unstubAllEnvs());

  it('rejects missing SMTP configuration on the production Node runtime', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('NEXT_RUNTIME', 'nodejs');
    [
      'SMTP_HOST',
      'SMTP_USER',
      'SMTP_PASS',
      'CONTACT_EMAIL_TO',
      'CONTACT_EMAIL_FROM',
    ].forEach((name) => vi.stubEnv(name, ''));
    await expect(register()).rejects.toThrow('SMTP configuration is required');
  });

  it('rejects invalid SMTP ports', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('NEXT_RUNTIME', 'nodejs');
    vi.stubEnv('SMTP_PORT', 'bad');
    await expect(register()).rejects.toThrow(
      'SMTP_PORT must be a valid TCP port',
    );
  });

  it('does not validate the edge runtime or development', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('NEXT_RUNTIME', 'edge');
    await expect(register()).resolves.toBeUndefined();
  });
});
