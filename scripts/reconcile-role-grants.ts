import { createLocalReq, getPayload } from 'payload';
import config from '@payload-config';
import { reconcileRoleGrants } from '../payload/roleGrants/reconcile';

const PRETTY_INDENT = 2;
const removeOrphans = process.argv.includes('--remove-orphans');
const createMissingFromUsers = process.argv.includes('--backfill-from-users');
const payload = await getPayload({ config });

try {
  const req = await createLocalReq({}, payload);
  const result = await reconcileRoleGrants({
    createMissingFromUsers,
    payload,
    req,
    removeOrphans,
  });
  process.stdout.write(
    `${JSON.stringify({ createMissingFromUsers, removeOrphans, ...result }, null, PRETTY_INDENT)}\n`,
  );
  if (result.orphanGrantIds.length > 0 && !removeOrphans) {
    process.stdout.write(
      'Orphan grants are unused. Re-run with --remove-orphans after confirming their users no longer exist.\n',
    );
  }
  if (result.missingUserIds.length > 0 && !createMissingFromUsers) {
    process.stdout.write(
      'Missing grants reported only. Post-cutover recovery must restore a verified grant backup; --backfill-from-users is pre-cutover only.\n',
    );
  }
} finally {
  await payload.destroy();
}
