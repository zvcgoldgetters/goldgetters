import config from '@payload-config';
import { REST_GET, REST_OPTIONS } from '@payloadcms/next/routes';
import { ensureMediaFileResponseHeaders } from '@/payload/media/privateMediaResponseHeaders';

type RouteContext = {
  params: Promise<{ filename: string[] }>;
};

const handleGet = REST_GET(config);
const handleOptions = REST_OPTIONS(config);

async function toSlugContext(context: RouteContext) {
  const { filename } = await context.params;
  return {
    params: Promise.resolve({ slug: ['media', 'file', ...filename] }),
  };
}

async function get(request: Request, context: RouteContext) {
  const response = await handleGet(request, await toSlugContext(context));
  return ensureMediaFileResponseHeaders(response);
}

async function options(request: Request, context: RouteContext) {
  const response = await handleOptions(request, await toSlugContext(context));
  return ensureMediaFileResponseHeaders(response);
}

export { get as GET, options as OPTIONS };
