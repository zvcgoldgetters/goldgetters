import { getCloudflareContext } from '@opennextjs/cloudflare';
import { resolveServerEnv } from './server';

const CLOUDFLARE_CONTEXT_SYMBOL = Symbol.for('__cloudflare-context__');

/**
 * Read request-scoped Worker bindings when running inside an active Cloudflare
 * Worker context. Uses synchronous `getCloudflareContext()` so Node.js (`next
 * dev`, Playwright e2e, Vercel) never spawns Wrangler's `getPlatformProxy()`.
 */
export function getRequestWorkerEnv(): NodeJS.ProcessEnv | undefined {
  try {
    const { env } = getCloudflareContext();
    const bindingEnv = Object.fromEntries(
      Object.entries(env).filter(
        (entry): entry is [string, string] => typeof entry[1] === 'string',
      ),
    );
    return { ...process.env, ...bindingEnv };
  } catch (error) {
    if (
      typeof process === 'undefined' ||
      !process.versions?.node ||
      Object.prototype.hasOwnProperty.call(
        globalThis,
        CLOUDFLARE_CONTEXT_SYMBOL,
      )
    ) {
      throw error;
    }
    return undefined;
  }
}

/** Resolve the same application settings from process env or request-scoped Worker variables. */
export function getRequestServerEnv() {
  return Promise.resolve(resolveServerEnv(getRequestWorkerEnv()));
}
