import type { Payload } from 'payload';
import { isValidAuthEmail, normalizeAuthEmail } from './otp';
import { withAuthDatabase } from './sqliteRetry';

/** Operator-only provisioning. The conditional insert and grant commit together. */
export async function provisionFirstAdministrator(
  payload: Payload,
  rawEmail: string,
): Promise<boolean> {
  const email = normalizeAuthEmail(rawEmail);
  if (!isValidAuthEmail(email)) {
    throw new Error('A valid administrator email is required.');
  }
  const results = await withAuthDatabase(payload, (client) =>
    client.batch(
      [
        {
          sql: `INSERT INTO users (email, roles) SELECT ?, ? WHERE NOT EXISTS (SELECT 1 FROM users)`,
          args: [email, JSON.stringify(['administrator'])],
        },
        {
          sql: `INSERT INTO role_grants (user_id, roles)
        SELECT id, ? FROM users WHERE email = ? AND changes() = 1`,
          args: [JSON.stringify(['administrator']), email],
        },
      ],
      'write',
    ),
  );
  return results[0]?.rowsAffected === 1 && results[1]?.rowsAffected === 1;
}
