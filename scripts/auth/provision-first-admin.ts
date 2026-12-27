import config from '../../payload.config';
import { getPayload } from 'payload';
import { provisionFirstAdministrator } from '../../payload/auth/provision';

const email = process.env.PAYLOAD_ADMIN_EMAIL;
if (!email) {
  throw new Error('Set PAYLOAD_ADMIN_EMAIL for operator provisioning.');
}
const payload = await getPayload({ config });
try {
  if (!(await provisionFirstAdministrator(payload, email))) {
    throw new Error('Provisioning refused: at least one user already exists.');
  }
  process.stdout.write(
    'First administrator provisioned. Sign in with an emailed login code.\n',
  );
} finally {
  await payload.destroy();
}
