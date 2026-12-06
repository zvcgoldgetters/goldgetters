/* eslint-disable functional/no-let, functional/immutable-data -- Capture one private audit report and sanitize startup. */
import { createHash, randomUUID } from 'node:crypto';
import {
  openSync,
  writeSync,
  fsyncSync,
  ftruncateSync,
  closeSync,
} from 'node:fs';
import { isAbsolute, join, resolve } from 'node:path';
import { getPayload } from 'payload';
import {
  importClubSettings,
  loadClubSettingsInput,
} from './club-settings-import';

const startedAt = new Date().toISOString();
const runId = randomUUID();
let report: number | undefined;
let audit: Record<string, unknown> = {
  importerVersion: '2',
  runId,
  startedAt,
  status: 'failed',
  errors: ['input_or_preflight_failure'],
  warnings: [],
};
let failed = true;
let auditRecorded = false;
const args = process.argv.slice(2);
const validMode =
  args.length >= 1 && args.length <= 2 && (!args[1] || args[1] === 'apply');
audit = {
  ...audit,
  manifestId: null,
  sourceTimestamp: null,
  environment: null,
  dryRun: validMode ? args[1] !== 'apply' : null,
  counts: {
    seen: 0,
    creates: 0,
    updates: 0,
    unchanged: 0,
    skipped: 0,
    unresolvedReferences: 0,
  },
};
try {
  const auditDir = process.env.CLUB_SETTINGS_AUDIT_DIR;
  if (!auditDir || !isAbsolute(auditDir)) {
    throw new Error();
  }
  const reportPath = join(auditDir, `club-settings-${runId}.json`);
  const { serverEnv } = await import('../../lib/env/server');
  if (
    serverEnv.databaseUri.startsWith('file:') &&
    resolve(serverEnv.databaseUri.slice(5)) === resolve(reportPath)
  ) {
    throw new Error();
  }
  report = openSync(reportPath, 'wx', 0o600);
  audit = { ...audit, status: 'running' };
  const initial = Buffer.from(`${JSON.stringify(audit)}\n`);
  if (writeSync(report, initial) !== initial.length) {
    throw new Error();
  }
  fsyncSync(report);
  audit = { ...audit, status: 'failed' };
  if (!args[0] || args.length > 2 || (args[1] && args[1] !== 'apply')) {
    throw new Error();
  }
  const input = await loadClubSettingsInput(args[0]);
  const apply = args[1] === 'apply';
  audit = {
    ...audit,
    manifestId: input.manifestId,
    sourceTimestamp: input.sourceTimestamp,
    environment: input.environment,
    dryRun: !apply,
    counts: {
      seen: 0,
      creates: 0,
      updates: 0,
      unchanged: 0,
      skipped: 0,
      unresolvedReferences: 0,
    },
  };
  const digest = createHash('sha256')
    .update(serverEnv.databaseUri)
    .digest('hex');
  if (
    input.environment === 'production' ||
    process.env.NODE_ENV === 'production' ||
    process.env.PAYLOAD_DROP_DATABASE === 'true' ||
    process.env.PAYLOAD_MIGRATING !== 'true' ||
    process.env.PAYLOAD_IMPORT_TRANSACTIONS !== 'true' ||
    typeof input.targetDigest !== 'string' ||
    input.targetDigest !== digest ||
    process.env.CLUB_SETTINGS_APPROVED_TARGET_SHA256 !== digest ||
    process.env.CLUB_SETTINGS_APPROVED_ENVIRONMENT !== input.environment
  ) {
    throw new Error();
  }
  audit = { ...audit, errors: ['initialization_failure'] };
  const { default: config } = await import('../../payload.config');
  const safeConfig = await config;
  safeConfig.logger = {
    options: { level: 'silent' },
  } as unknown as typeof safeConfig.logger;
  const payload = await getPayload({ config: Promise.resolve(safeConfig) });
  try {
    audit = {
      ...audit,
      errors: ['execution_failure'],
      counts: {
        seen: 1,
        creates: 0,
        updates: 0,
        unchanged: 0,
        skipped: 0,
        unresolvedReferences: 0,
      },
    };
    const result = await importClubSettings(payload, input.projection, !apply);
    audit = {
      ...audit,
      status: 'completed',
      errors: [],
      counts: {
        seen: 1,
        creates: 0,
        updates: Number(result.action === 'update'),
        unchanged: Number(result.action === 'unchanged'),
        skipped: 0,
        unresolvedReferences: 0,
      },
    };
    failed = false;
  } catch (error) {
    if (
      error instanceof Error &&
      /^Unresolved reference: (currentTeam|currentSeason|currentLeague|defaultVenue)$/.test(
        error.message,
      )
    ) {
      audit = {
        ...audit,
        errors: ['unresolved_reference'],
        unresolvedFields: [error.message.split(': ')[1]],
        counts: {
          seen: 1,
          creates: 0,
          updates: 0,
          unchanged: 0,
          skipped: 1,
          unresolvedReferences: 1,
        },
      };
    } else if (
      error instanceof Error &&
      error.message === 'Commit verification failed'
    ) {
      audit = { ...audit, errors: ['commit_verification_failed'] };
    }
  } finally {
    await payload.destroy();
  }
} catch {
  // The audit uses only stable diagnostic codes, never paths, values or driver errors.
  if (!failed) {
    failed = true;
    audit = { ...audit, status: 'failed', errors: ['shutdown_failure'] };
  } else {
    audit = { ...audit, status: 'failed' };
  }
} finally {
  if (report !== undefined) {
    try {
      const bytes = Buffer.from(
        `${JSON.stringify({ ...audit, finishedAt: new Date().toISOString() })}\n`,
      );
      ftruncateSync(report, 0);
      const complete =
        writeSync(report, bytes, 0, bytes.length, 0) === bytes.length;
      fsyncSync(report);
      closeSync(report);
      auditRecorded = complete;
      if (!complete) {
        failed = true;
      }
    } catch {
      failed = true;
    }
  }
}
if (!auditRecorded) {
  process.stderr.write(
    'Club settings import failed; private audit could not be recorded.\n',
  );
  process.exit(1);
}
if (failed) {
  process.stderr.write(
    `Club settings import failed; private audit recorded for run ${runId}.\n`,
  );
  process.exit(1);
}
process.stdout.write(
  `Club settings import completed; private audit recorded for run ${runId}.\n`,
);
