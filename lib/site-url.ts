import { resolvePayloadServerUrl } from './env/server';

export function getSiteUrl(env: NodeJS.ProcessEnv = process.env): URL {
  return new URL(resolvePayloadServerUrl(env));
}
