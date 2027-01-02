import type { SanitizedConfig } from 'payload';
import { getRequestWorkerEnv } from '../../lib/env/request';
import { createPayloadRuntimeConfig } from './createPayloadRuntimeConfig';

/** Use normal process env on Node/Vercel and the same variable names from Worker bindings. */
export async function getRequestPayloadConfig(): Promise<SanitizedConfig> {
  if (process.env.NEXT_PHASE === 'phase-production-build') {
    return createPayloadRuntimeConfig();
  }

  const workerEnv = getRequestWorkerEnv();
  return workerEnv
    ? createPayloadRuntimeConfig(workerEnv, true)
    : createPayloadRuntimeConfig();
}
