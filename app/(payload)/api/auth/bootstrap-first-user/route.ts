import { authResponseHeaders, HTTP_FORBIDDEN } from '@/lib/auth/http';

export const dynamic = 'force-dynamic';

function post(): Response {
  return Response.json(
    { error: 'First administrator provisioning requires operator access.' },
    { status: HTTP_FORBIDDEN, headers: authResponseHeaders() },
  );
}

export { post as POST };
