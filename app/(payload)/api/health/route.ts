import { getRequestPayloadConfig } from '@/payload/config/requestPayloadConfig';
import { NextResponse } from 'next/server';
import { getPayload } from 'payload';

export const dynamic = 'force-dynamic';

const HTTP_OK = 200;
const HTTP_SERVICE_UNAVAILABLE = 503;

function noStoreHeaders(): Headers {
  const headers = new Headers();
  headers.set('Cache-Control', 'no-store');
  return headers;
}

async function get() {
  try {
    const payload = await getPayload({
      config: await getRequestPayloadConfig(),
    });
    await payload.count({
      collection: 'seasons',
      overrideAccess: true,
    });

    return NextResponse.json(
      { status: 'ok', database: 'ok' },
      {
        status: HTTP_OK,
        headers: noStoreHeaders(),
      },
    );
  } catch {
    return NextResponse.json(
      { status: 'error', database: 'unavailable' },
      {
        status: HTTP_SERVICE_UNAVAILABLE,
        headers: noStoreHeaders(),
      },
    );
  }
}

export { get as GET };
