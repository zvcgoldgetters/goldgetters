import { expandConfig } from '@libsql/core/config';
import { encodeBaseUrl } from '@libsql/core/uri';
import { validateProductionEnv } from '../lib/env/validate';

const result = validateProductionEnv();
const emptyValues = new Set(['', '""', "''", 'null', 'undefined']);
const databaseUri = [process.env['DATABASE_URI'], process.env['DATABASE_URL']]
  .map((value) => value?.trim())
  .find((value) => value && !emptyValues.has(value.toLowerCase()));
// Use the pinned client's parser without opening a database or network connection.
function isValidDatabaseUri(uri: string): boolean {
  try {
    const config = expandConfig({ url: uri }, true);
    if (config.scheme === 'file') {
      const authority = config.authority;
      return (
        !authority ||
        (['', 'localhost'].includes(authority.host.toLowerCase()) &&
          authority.port === undefined &&
          authority.userinfo === undefined)
      );
    }
    if (
      (['http', 'ws'].includes(config.scheme) && config.tls) ||
      (['https', 'wss'].includes(config.scheme) && !config.tls)
    ) {
      return false;
    }
    encodeBaseUrl(config.scheme, config.authority, config.path);
    return true;
  } catch {
    // Client parsing errors can contain the supplied URL; never print them.
    return false;
  }
}
const validDatabaseUri = !databaseUri || isValidDatabaseUri(databaseUri);

result.errors.forEach((error) => console.error(`Error: ${error}`));
result.warnings.forEach((warning) => console.error(`Warning: ${warning}`));
if (!validDatabaseUri) {
  console.error(
    'Error: DATABASE_URI / DATABASE_URL must be a valid libSQL database URL.',
  );
}
if (!result.valid || !validDatabaseUri) {
  // Let pending output drain before reporting failure.
  // eslint-disable-next-line functional/immutable-data
  process.exitCode = 1;
} else {
  process.stdout.write('Production environment validation passed.\n');
}
