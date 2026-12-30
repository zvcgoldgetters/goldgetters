import { NextResponse, type NextRequest } from 'next/server';
import { resolveLegacyDrupalUserRedirectPath } from '@/features/team/legacy-user-redirect';

export const dynamic = 'force-dynamic';

type RouteContext = {
  params: Promise<{ uid: string }>;
};

async function get(request: NextRequest, context: RouteContext) {
  const { uid } = await context.params;
  const targetPath = await resolveLegacyDrupalUserRedirectPath(uid);

  if (targetPath) {
    return NextResponse.redirect(new URL(targetPath, request.url), 308);
  }

  return NextResponse.redirect(new URL('/team', request.url), 307);
}

export { get as GET };
