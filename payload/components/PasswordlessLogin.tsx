import type { ServerProps } from 'payload';
import { PasswordlessLoginClient } from './PasswordlessLoginClient';

const DUMMY_ORIGIN = 'https://local.invalid';
const DEFAULT_ADMIN_REDIRECT = '/admin';

export function resolveSafeAdminRedirect(rawRedirect: unknown): string {
  if (
    typeof rawRedirect !== 'string' ||
    !rawRedirect.startsWith('/') ||
    rawRedirect.startsWith('//') ||
    rawRedirect.startsWith('/\\')
  ) {
    return DEFAULT_ADMIN_REDIRECT;
  }

  try {
    const parsed = new URL(rawRedirect, DUMMY_ORIGIN);
    const destination = `${parsed.pathname}${parsed.search}${parsed.hash}`;
    if (
      parsed.origin !== DUMMY_ORIGIN ||
      destination.startsWith('//') ||
      !(parsed.pathname === '/admin' || parsed.pathname.startsWith('/admin/'))
    ) {
      return DEFAULT_ADMIN_REDIRECT;
    }
    return destination;
  } catch {
    return DEFAULT_ADMIN_REDIRECT;
  }
}

export function PasswordlessLogin({ searchParams }: ServerProps) {
  const redirectTo = resolveSafeAdminRedirect(searchParams?.redirect);
  return (
    <>
      <h1>Log in</h1>
      <PasswordlessLoginClient redirectTo={redirectTo} />
    </>
  );
}
