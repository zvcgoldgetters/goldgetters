import { getPayload } from 'payload';
import { lstatSync, realpathSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { basename, dirname } from 'node:path';

function assertFixtureDatabase(databaseUri: string | undefined): void {
  const refusal =
    'Statistics fixtures require the temporary Playwright database.';
  // A file URL parser alone accepts relative file: URLs and silently drops a query.
  if (
    !databaseUri?.startsWith('file:/') ||
    /[?#]/.test(databaseUri) ||
    process.env.DATABASE_AUTH_TOKEN
  ) {
    throw new Error(refusal);
  }

  const databasePath = fileURLToPath(databaseUri);
  // Validate the same path libSQL will open without relying on URL normalization.
  if (
    databaseUri !== `file:${databasePath}` &&
    databaseUri !== pathToFileURL(databasePath).href
  ) {
    throw new Error(refusal);
  }

  const directory = realpathSync(dirname(databasePath));
  const stats = lstatSync(databasePath, { throwIfNoEntry: false });
  if (
    dirname(directory) !== realpathSync(tmpdir()) ||
    !basename(directory).startsWith('goldgetters-e2e-') ||
    (stats && !stats.isFile())
  ) {
    throw new Error(refusal);
  }
}

assertFixtureDatabase(process.env.DATABASE_URI);

const { default: config } = await import('../payload.config');
const payload = await getPayload({ config });

try {
  // Playwright workers share this local database across browser projects.
  await payload.db.drizzle.run('PRAGMA journal_mode = WAL');
  await payload.create({ collection: 'seasons', data: { name: '2024-2025' } });
  await payload.create({
    collection: 'albums',
    data: {
      title: 'Winteralbum',
      eventDate: '2025-01-11',
      _status: 'published',
    },
  });
  await payload.create({
    collection: 'albums',
    data: {
      title: 'Herfstalbum',
      eventDate: '2025-10-11',
      _status: 'published',
    },
  });
} finally {
  await payload.destroy();
}
