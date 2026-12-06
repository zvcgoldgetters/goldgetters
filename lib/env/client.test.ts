import { afterEach, describe, expect, it, vi } from 'vitest';

describe('clientEnv', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it('defaults turnstileSiteKey to an empty string and reads NEXT_PUBLIC_TURNSTILE_SITE_KEY', async () => {
    vi.stubEnv('NEXT_PUBLIC_TURNSTILE_SITE_KEY', '');
    const emptyModule = await import('./client');
    expect(emptyModule.clientEnv.turnstileSiteKey).toBe('');

    vi.resetModules();
    vi.stubEnv('NEXT_PUBLIC_TURNSTILE_SITE_KEY', 'site-key-123');
    const configuredModule = await import('./client');
    expect(configuredModule.clientEnv.turnstileSiteKey).toBe('site-key-123');
  });
});
