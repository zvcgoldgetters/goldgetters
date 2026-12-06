import { getPayload } from 'payload';
import { loadPayloadInput } from './payload-input';
import { runPayloadRecords } from './payload-run';

const args = process.argv.slice(2);
if (!args[0] || args.length > 2 || (args[1] && args[1] !== 'apply')) {
  throw new Error('Provide a config path and optional apply argument');
}
const input = await loadPayloadInput(args[0]);
const apply = args[1] === 'apply';
if (input.environment === 'production' && apply) {
  throw new Error(
    'Production apply requires a separately approved cutover procedure',
  );
}
if (
  process.env.PAYLOAD_DROP_DATABASE === 'true' ||
  process.env.NODE_ENV === 'production'
) {
  throw new Error('Database drop and production mode are not permitted');
}
if (process.env.PAYLOAD_MIGRATING !== 'true') {
  throw new Error('PAYLOAD_MIGRATING=true is required');
}
if (process.env.PAYLOAD_IMPORT_TRANSACTIONS !== 'true') {
  throw new Error('PAYLOAD_IMPORT_TRANSACTIONS=true is required');
}
const { default: config } = await import('../../payload.config');
const payload = await getPayload({ config });
try {
  const report = await runPayloadRecords(payload, { ...input, dryRun: !apply });
  process.stdout.write(`${JSON.stringify(report)}\n`);
} finally {
  await payload.destroy();
}
