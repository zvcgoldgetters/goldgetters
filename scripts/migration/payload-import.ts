/* eslint-disable functional/no-loop-statements, functional/no-let -- Parse CLI flags sequentially before loading Payload. */
import { getPayload } from 'payload';
import { loadPayloadInput } from './payload-input';
import { runPayloadRecords } from './payload-run';

const args = process.argv.slice(2);
const configPath = args[0];
if (!configPath || configPath.startsWith('--')) {
  throw new Error('Provide a config path and optional apply or run flags');
}

let apply = false;
let detectMissing = false;
let useLastCompletedWatermark = false;
let continueOnError = false;
let since: string | undefined;
let resumeRunId: string | undefined;
let maxRetries = 0;

for (const flag of args.slice(1)) {
  if (flag === 'apply') {
    apply = true;
  } else if (flag === '--detect-missing') {
    detectMissing = true;
  } else if (flag === '--auto-watermark') {
    useLastCompletedWatermark = true;
  } else if (flag === '--continue-on-error') {
    continueOnError = true;
  } else if (flag.startsWith('--since=')) {
    since = flag.slice('--since='.length);
  } else if (flag.startsWith('--resume=')) {
    resumeRunId = flag.slice('--resume='.length);
  } else if (flag.startsWith('--retries=')) {
    const parsed = Number(flag.slice('--retries='.length));
    if (!Number.isSafeInteger(parsed) || parsed < 0) {
      throw new Error('Invalid --retries value');
    }
    maxRetries = parsed;
  } else {
    throw new Error('Provide a config path and optional apply argument');
  }
}

const input = await loadPayloadInput(configPath);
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
  const report = await runPayloadRecords(payload, {
    ...input,
    dryRun: !apply,
    detectMissing,
    useLastCompletedWatermark,
    continueOnError,
    since,
    resumeRunId,
    maxRetries,
  });
  const output =
    input.ignoredReferences.length > 0
      ? { ...report, ignoredReferences: input.ignoredReferences }
      : report;
  process.stdout.write(`${JSON.stringify(output)}\n`);
} finally {
  await payload.destroy();
}
