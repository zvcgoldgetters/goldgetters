import config from '@/payload.config';
import {
  HTTP_BAD_REQUEST,
  HTTP_OK,
  HTTP_TOO_MANY_REQUESTS,
  authResponseHeaders,
  parseJsonBody,
  readClientIp,
} from '@/lib/auth/http';
import { requestOtpLogin } from '@/payload/auth/otp';
import { NextResponse } from 'next/server';
import { getPayload } from 'payload';

export const dynamic = 'force-dynamic';

const GENERIC_MESSAGE =
  'If an account exists for this email address, a 6-digit login code has been sent.';

async function post(request: Request) {
  const body = await parseJsonBody(request);
  const email = typeof body?.email === 'string' ? body.email : '';
  if (!email.trim()) {
    return NextResponse.json(
      { error: 'Email is required.' },
      { status: HTTP_BAD_REQUEST, headers: authResponseHeaders() },
    );
  }

  const payload = await getPayload({ config });
  const result = await requestOtpLogin({
    email,
    ip: readClientIp(request),
    payload,
  });

  if (!result.ok) {
    return NextResponse.json(
      { error: 'Too many requests. Please try again later.' },
      { status: HTTP_TOO_MANY_REQUESTS, headers: authResponseHeaders() },
    );
  }

  return NextResponse.json(
    { ok: true, message: GENERIC_MESSAGE },
    { status: HTTP_OK, headers: authResponseHeaders() },
  );
}

export { post as POST };
