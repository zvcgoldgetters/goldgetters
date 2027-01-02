/* THIS FILE WAS GENERATED AUTOMATICALLY BY PAYLOAD. */
/* DO NOT MODIFY IT BECAUSE IT COULD BE REWRITTEN AT ANY TIME. */
import { getRequestPayloadConfig } from '@/payload/config/requestPayloadConfig';
import { NotFoundPage, generatePageMetadata } from '@payloadcms/next/views';
import { importMap } from '../importMap';

type Args = {
  params: Promise<{
    segments: string[];
  }>;
  searchParams: Promise<{
    [key: string]: string | string[];
  }>;
};

export const generateMetadata = async ({ params, searchParams }: Args) =>
  generatePageMetadata({
    config: getRequestPayloadConfig(),
    params,
    searchParams,
  });

const NotFound = async ({ params, searchParams }: Args) =>
  NotFoundPage({
    config: getRequestPayloadConfig(),
    params,
    searchParams,
    importMap,
  });

export default NotFound;
