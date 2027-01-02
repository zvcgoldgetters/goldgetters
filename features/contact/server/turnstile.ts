import { serverEnv } from '@/lib/env/server';

export async function verifyTurnstileToken(
  token: string,
  secretKey = serverEnv.turnstileSecretKey,
): Promise<boolean> {
  if (!secretKey) {
    return false;
  }

  try {
    const headers = new Headers();
    headers.set('Content-Type', 'application/json');
    const response = await fetch(
      'https://challenges.cloudflare.com/turnstile/v0/siteverify',
      {
        method: 'POST',
        headers,
        body: JSON.stringify({
          secret: secretKey,
          response: token,
        }),
      },
    );

    if (!response.ok) {
      return false;
    }
    const data = (await response.json()) as { success?: boolean };
    return data.success === true;
  } catch {
    return false;
  }
}
