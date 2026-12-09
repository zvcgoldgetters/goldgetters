import { createClient, type Client } from '@libsql/client';
import type { SQLiteAdapter } from '@payloadcms/db-sqlite';
import type { Payload } from 'payload';

/** A fresh connection on each retry discards any stale SQLite snapshot. */
export async function withAuthDatabase<T>(
  payload: Payload,
  operation: (client: Client) => Promise<T>,
): Promise<T> {
  const maxRetries = 8;
  // Each retry must release the connection before opening another.
  /* eslint-disable functional/no-loop-statements, functional/no-let */
  for (let attempt = 0; ; attempt += 1) {
    const client = createClient(
      (payload.db as unknown as SQLiteAdapter).clientConfig,
    );
    try {
      return await operation(client);
    } catch (error) {
      const message = error instanceof Error ? error.message : '';
      if (
        !/SQLITE_BUSY|database is locked/i.test(message) ||
        attempt >= maxRetries
      ) {
        throw error;
      }
    } finally {
      client.close();
    }
    await new Promise((resolve) => setTimeout(resolve, 10 * 2 ** attempt));
  }
  /* eslint-enable functional/no-loop-statements, functional/no-let */
}
