import config from '@/payload.config';
import {
  HTTP_BAD_REQUEST,
  HTTP_OK,
  HTTP_UNAUTHORIZED,
  authResponseHeaders,
  parseJsonBody,
} from '@/lib/auth/http';
import { verifyOtpLogin } from '@/payload/auth/otp';
import { NextResponse } from 'next/server';
import { getPayload } from 'payload';

export const dynamic = 'force-dynamic';

async function post(request: Request) {
  const body = await parseJsonBody(request);
  const email = typeof body?.email === 'string' ? body.email : '';
  const code = typeof body?.code === 'string' ? body.code : '';

  if (!email.trim() || !code.trim()) {
    return NextResponse.json(
      { error: 'Email and 6-digit code are required.' },
      { status: HTTP_BAD_REQUEST, headers: authResponseHeaders() },
    );
  }

  const payload = await getPayload({ config });
  const result = await verifyOtpLogin({ code, email, payload });

  if (!result.ok) {
    return NextResponse.json(
      { error: 'Invalid or expired login code.' },
      { status: HTTP_UNAUTHORIZED, headers: authResponseHeaders() },
    );
  }

  return NextResponse.json(
    {
      exp: result.exp,
      user: {
        id: result.user.id,
        email: result.user.email,
        roles: result.user.roles,
      },
    },
    { status: HTTP_OK, headers: authResponseHeaders(result.setCookie) },
  );
}

export { post as POST };
