import { sqliteAdapter } from '@payloadcms/db-sqlite';
import type { SanitizedConfig } from 'payload';
import { resolveServerEnv } from '../../lib/env/server';
import { jsquashSharp } from '../media/jsquashSharp';
import { createPayloadConfig } from './createPayloadConfig';
import { createMediaStorage } from '../s3Storage';

const REMOTE_LIBSQL_PROTOCOLS = new Set(['https:', 'libsql:']);

function assertWorkerDatabaseUrl(rawUrl: string): string {
  const url = URL.canParse(rawUrl) ? new URL(rawUrl) : undefined;
  if (!url) {
    throw new Error(
      'DATABASE_URL must be a valid remote libSQL URL on Workers',
    );
  }
  if (!REMOTE_LIBSQL_PROTOCOLS.has(url.protocol)) {
    throw new Error(
      'Workers require DATABASE_URL to use libsql:// or https://',
    );
  }
  return rawUrl;
}

/** Build the same Payload schema, image pipeline, Turso client and S3 storage on either runtime. */
export async function createPayloadRuntimeConfig(
  env: NodeJS.ProcessEnv = process.env,
  worker = false,
): Promise<SanitizedConfig> {
  const resolved = resolveServerEnv(env);
  const databaseUrl = worker
    ? assertWorkerDatabaseUrl(resolved.databaseUri)
    : resolved.databaseUri;
  const storage = createMediaStorage(env);
  return createPayloadConfig({
    env,
    sharp: jsquashSharp,
    plugins: [storage],
    db: sqliteAdapter({
      transactionOptions:
        env.PAYLOAD_IMPORT_TRANSACTIONS === 'true' ? {} : false,
      client: {
        url: databaseUrl,
        authToken: resolved.databaseAuthToken,
      },
      ...(worker ? { push: false } : {}),
    }),
  });
}
